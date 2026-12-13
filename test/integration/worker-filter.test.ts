import {test} from 'node:test';
import assert from 'node:assert/strict';
import {startHarness} from '../helpers/harness.ts';
import {nextDueAt} from '../../src/server/jobs/queue.ts';
import {Worker} from '../../src/server/jobs/worker.ts';
test('restricted local worker leaves unrelated jobs for the web process',async()=>{
 const h=await startHarness({WORKER_QUEUES:'housekeeping'});
 try{
  const unrelated=await h.ctx.jobs.enqueue('gmail.sync',{userId:'not-a-real-user'});
  const allowed=await h.ctx.jobs.enqueue('housekeeping',{});
  await h.worker.drain();
  const rows=(await h.ctx.db.query<any>('SELECT id,status FROM jobs WHERE id=ANY($1::bigint[])',[[unrelated,allowed]])).rows;
  assert.equal(rows.find(r=>r.id===unrelated)?.status,'queued');
  assert.equal(rows.find(r=>r.id===allowed)?.status,'done');
  const future=new Date(h.clock.now.getTime()+600000);await h.ctx.jobs.enqueue('housekeeping',{}, {runAt:future});
  assert.equal((await nextDueAt(h.ctx.db,['housekeeping']))?.toISOString(),future.toISOString(),'unrelated due jobs must not force reminder-only polling');
  h.ctx.cfg.workerQueues=['unsupported'];assert.throws(()=>new Worker(h.ctx),/Unsupported/);
 }finally{delete process.env.WORKER_QUEUES;await h.close();}
});
