# Notes for Claude

A personal habit tracker (requirements came from the owner as a PRD, "Onrise-inspired"). Web-first in
TypeScript (Vite + Preact), served from GitHub Pages, installable as a PWA; a native iOS wrapper may come
later. README, `docs/DATA_FORMAT.md`, `docs/GOOGLE_SHEETS.md`, `docs/ROADMAP.md` hold the details.

## Layout

- `src/core` – rules with no DOM: `types.ts` (data model), `stats.ts` (completion, streaks, rates),
  `breakdown.ts` (per-activity metrics), `lookback.ts` (Look back ranges, squares and to-do counts), `goals.ts` (goal progress, pace, check-ins), `ops.ts` (all mutations), `exporter.ts`, `importer.ts` (validate,
  migrate, merge), `sheets.ts`, `periods.ts`, `units.ts`, `zip.ts`.
- `src/ui` – Preact screens: `today.tsx` (Habits), `habitEditor.tsx`, `habitStats.tsx`, `journal.tsx`, `todo.tsx`,
  `goals.tsx` (Year tab: goals and the Goals / Look back switch), `lookback.tsx` (Look back), `settings.tsx` (a full page from the gear on Habits, not a tab); `common.tsx` has the palette, `TitleMenu` and line icons; `sheet.tsx` has bottom sheets and
  full-screen pages (`{ page: true }`). `store.ts` holds the one `AppData` in localStorage (`habits:data`) and
  `mutate()` saves and redraws. Sheets settings live in `habits:sync` and are never exported.
- `apps-script/Code.gs` – runs in the user's Google Sheet; tested through a fake in `tests/backup.test.ts`.

## Rules to keep

- Completions are derived from records, never stored (prevents double counting).
- A habit's effective start is `habitStart(habit, index)`: its start date, or an earlier back-filled record.
  Pass it as `isScheduled`'s `start` wherever records are at hand, or back-filled days go uncounted (0.4.3 fix).
- There is no "partly done" (owner's request, 0.3): a day with any record is done; `DayStatus` is only
  `none`, `met` or `exceeded`. Older `min` records and days short of an old daily amount count as done.
- Activity types and measurement fields are archived, not removed; records keep their own unit.
- Goal edits append to `habit.goals` so past days keep their goal.
- Changing the stored shape: bump `SCHEMA_VERSION`, add a step to `migrate`, update `docs/DATA_FORMAT.md`,
  add a test. Old backups must stay restorable.
- Every mutation sets `updatedAt`; deletions add a tombstone (merge depends on both).
- The Habits screen is the weekly card view (`WeekCard` in `src/ui/today.tsx`, modelled on a screenshot the
  owner sent). Tapping a day mark toggles a plain habit and opens the activity picker for older habits that
  still have activity types. The expanded card shows only Add note, Stats and Edit (owner's request, 0.3).
- Since 0.3 the editor no longer offers icons, daily amounts, activity types, measurements, reminders,
  category, description or start date, and there is no Progress tab. The data model still has them so older
  data keeps working; saving a habit must leave them untouched.
- Habit colors are soft (`SOFT_COLORS`); text on them is dark. The app accent (`ACCENTS`) stays deep.
- Journal and To-do follow the owner's "calm and minimalist" brief: a title menu top left, a thin + top
  right, plain lists, no extra chrome.
- To-do opens on the overview of lists (`TodoScreen` keeps the open list in local state, so it resets when the
  tab is left or tapped again). An open list tints the app by setting `--tint` and the `tinted` class on
  `<html>`, which overrides `--bg`; this must stay a layout effect so the tint never outlives the screen.
- Habits link to to-do lists (`habit.todoListIds`). `updateTodo` does the linking in core: ticking an item adds
  a record for today with `todoId` to each active linked habit; unticking deletes exactly the records with that
  `todoId`. Keep it in `ops.ts` so every screen behaves the same.
- Journal habits (`habit.journalLink`: `off`, `journal`, `all`): `saveJournal` adds a record with `journalId` for
  each active linked habit when an entry is created, moves those records when its date changes, and
  `deleteJournal` deletes them. Like the to-do links, this lives in `ops.ts`.
- The To-do home page can expand every list in place (`habits:todo-expanded` in localStorage, a device
  preference, not app data); the expanded cards reuse `TodoRow`.
- Look back (Year tab) is computed from records and to-dos, never stored. To keep to-do history, Clear sets
  `cleared` and deleting a list with ticked-off to-dos sets `archived`; list pickers use `visibleTodoLists`.
  Look back's strongest squares mix toward `--lb-ink` (dark in light mode, light in dark mode). To-do bars are
  stacked by list in the list's color, deepened by `--lb-deep` in light mode so pale colors keep 3:1 contrast;
  legend dots use the same shade.
- Goals for the year (`data.goals`, `YearGoal` in `types.ts`, not to be confused with a habit's `goals[]`
  versions): progress is derived in `core/goals.ts`, never stored; only `count` (+1 days in `log`) and `steps`
  keep their own state. A monthly check-in is a journal entry with `checkin: 'YYYY-MM'`; a goal's line in it
  reads `Title: …`, which is how check-in-only cards find their quote.
- Starred to-dos: `setTodoStar` in `ops.ts` enforces at most `MAX_STARRED` (5) open starred to-dos across all
  lists; `starredTodos` gives them in the order starred; ticking one off clears its star.
- Journal entries have `kind` `journal` or `note` (a note has exactly one habit in `habitIds`). Deleting a
  habit turns its notes into journal entries.
- The seven acceptance scenarios from the PRD are tests in `tests/scenarios.test.ts`.

## Working here

- `npm run typecheck`, `npm test`, `npm run build`. Vite 8 (oxc), TypeScript 7, Preact 11, Vitest 5.
- Screenshots: `npm run build`, `npx vite preview --port 4173` in the background, then a Playwright script
  (`NODE_PATH=/opt/node-tools/node_modules`). The owner uses an **iPhone 17**: Playwright has no preset, so use
  `devices['iPhone 15 Pro']` with `viewport: { width: 402, height: 874 }`, `deviceScaleFactor: 3`. Seed data by
  writing `habits:data` to localStorage.
- Never push to `main`; one PR per round of changes. Keep `CHANGELOG.md` and `docs/ROADMAP.md` current.
- Deploys: `.github/workflows/deploy.yml` has a `build` job (uploads the site once) and a `deploy` job. If a
  deploy fails, "Re-run failed jobs" is safe; or start a fresh run with workflow_dispatch. Check them through the
  GitHub Actions tools; this sandbox cannot load the site.
- The Google Sheets backup has only been tested against the fake, not a live deployment (as of 0.3.0).
