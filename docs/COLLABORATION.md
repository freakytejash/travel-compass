# Working together: Claude, ChatGPT and Tejash

Tejash manages the tasks. Claude and ChatGPT both write code. These rules keep the two assistants from overwriting each other or causing merge conflicts. Both assistants must read this file before starting any task.

## 1. One task, one branch, one assistant

- Every task gets its own branch, created from the **latest** `main`:
  ```bash
  git fetch origin
  git switch -c claude/<short-task-name> origin/main   # or chatgpt/<short-task-name>
  ```
- Never commit straight to `main`. Tejash merges the branches.
- Only one assistant works on a task at a time. If a task moves to the other assistant, it continues on the same branch.

## 2. Don't edit the same files at the same time

Before starting, write the task in the board below with the files you expect to change. If another open task lists the same file, wait for it to be merged or ask Tejash to choose an order.

These files are edited often and cause most conflicts. Change only the lines your task needs, and never reformat or reorder them:

- `src/server/app.ts` (routes)
- `src/server/services/planning.ts`
- `src/web/views/trip.ts`
- `public/styles.css`
- `README.md` (Commands table: add rows at the end of the table, never reorder)
- `docs/FEATURE_STATUS.md`

Prefer adding a new file over growing one of these. For example, city-specific data goes in `src/shared/curatedGuides.ts`, not in planner or view code.

## 3. Small changes, merged quickly

- Keep each branch small (ideally under ~300 changed lines) and focused on one task.
- No drive-by refactors, renames or formatting changes outside the task.
- New database changes get the **next free number** in `migrations/`. Check `main` right before committing, because two branches must never use the same number.

## 4. Before handing back to Tejash

Run all of these and paste the results in the hand-back message:

```bash
git fetch origin && git rebase origin/main   # bring the branch up to date; fix conflicts here, not on main
npm run typecheck
npm test                                     # needs TEST_DATABASE_URL pointing at a throwaway database, never Neon
git diff --check
```

The hand-back message lists: the branch name, the files changed, the test result, and anything Tejash must do (settings, Render, secrets). Every new command goes in the README Commands table.

## 5. Delivery when the assistant cannot push

If an assistant cannot push to GitHub, it delivers a patch made against a named `main` commit:

```bash
git format-patch origin/main --stdout > <task>.patch   # assistant side
git fetch origin && git switch -c <ai>/<task> origin/main && git am <task>.patch   # Tejash side
```

If `git am` reports a conflict, run `git am --abort` and send the error to the assistant that made the patch. Don't fix it by hand on `main`.

## 6. Shared rules (both assistants)

- Never put secrets in git, chat, tests or docs. They live in Render and GitHub secrets only.
- Never invent data: no placeholder prices, venues, opening hours or dates. Curated data must have a source URL and a checked-at date.
- Avoid em-dashes in docs and user-facing text; use a plain hyphen.
- Explain errors in plain words and name the exact setting or step to fix.

## Task board

Update this table when you start or finish a task. Keep finished tasks for one week, then delete them.

| Status | Assistant | Branch | Task | Files |
|---|---|---|---|---|
| Ready to merge | Claude | `claude/readme-curated-guides` | Curated city guides moved to data; README commands; this guide | `src/shared/curatedGuides.ts` (new), `src/shared/prague.ts`, `src/server/services/pragueGuide.ts`, `src/server/services/pragueRefresh.ts`, `test/unit/curated-guides.test.ts` (new), `README.md`, `docs/COLLABORATION.md` (new) |
