#!/bin/bash
# Private non-commercial test worker. Secrets stay in an ignored local file.
set -euo pipefail
cd "$(dirname "$0")/.."
if [ ! -f .env.worker ]; then
  echo 'Create .env.worker using docs/BETA_TESTING.md first. Never commit or share its contents.'
  exit 1
fi
node --input-type=module -e 'import fs from "node:fs"; if ((fs.statSync(".env.worker").mode & 0o077)!==0) {console.error("Run chmod 600 .env.worker before starting.");process.exit(1);}'
export RUN_WORKER_IN_PROCESS=false
export INDEPENDENT_WORKER_ENABLED=true
export WORKER_QUEUES='notify.send,notify.reschedule'
export COMMERCIAL_MODE=false
export COMMERCE_ENABLED=false
if [ "$(uname -s)" = Darwin ]; then
  exec /usr/bin/caffeinate -i node --env-file=.env.worker src/server/jobs/worker-main.ts
else
  exec node --env-file=.env.worker src/server/jobs/worker-main.ts
fi
