# Household Budget

Self-hosted budget app for one household sharing one budget. SvelteKit, SQLite, Docker Compose.

Read [architecture.md](architecture.md) before starting work. It holds the scope, data model, calculation rules and build phases.

## Current status

Version 1 is finished; [CHANGELOG.md](CHANGELOG.md) lists what each release changed. If `CLAUDE.local.md` exists, it holds the owner's notes on their own server and data, and what is next. Keep names, figures, addresses and anything else about a real household there, never in a tracked file.

## Working agreement

- Work in small steps and commit after each working one. Never commit `.env`, databases or backups.
- Commit to `main`. Push only when the owner asks.
- Versions follow semver, as `CHANGELOG.md` explains: major needs work by hand or is a redesign, minor adds features (automatic migrations included), patch fixes bugs or makes small changes that add no feature and change no behaviour, such as moving a switch. 1.0.0 is the definition of done in architecture.md. What's new in Menu shows `CHANGELOG.md`, so write entries for the owners, in the format `src/lib/release-notes.ts` reads. Release a finished batch of work, not each commit, following the steps in `docs/development.md`, and mark versions that change the database. Never move or reuse a tag that has been pushed.
- Keep the docs current: `README.md` and `docs/` for people who install and use the app, `docs/development.md` for setup, tests and releases. `npm run screenshots` makes the README's pictures again after a visible change.
- If a design decision changes, update architecture.md in the same commit.
- Items marked [DEFAULT] in architecture.md can be changed. Ask before changing anything else there.
- Before ending a session, update "Current status" in `CLAUDE.local.md`: what's done, what's next, and any problems.

## Rules that are easy to break

- Money is integer cents, never floats. Percentages are basis points.
- Budget arithmetic belongs in `src/lib/domain`: pure functions, no database imports, always unit-tested.
- A transfer or card payment is one row with `account_id` and `to_account_id`, never a pair.
- Expense and income amounts are positive in their normal direction. Negative means money back.
- Behaviour follows a category's kind and `counts_toward_totals`, never its name. What each kind allows is in `src/lib/domain/transactions.ts`, shared by the form and the service.
- A `saving` transaction's sign depends on which account is external. Total it with `categoryAmount`, never by adding up `amount_cents`.
- No account has a balance. The table `starting_balances` holds old entries that nothing uses; don't read or delete them. `running_total_starts` is the one in use. External accounts are left out of the accounts panel.
- The same name can exist in two kinds. Look up categories by id.
- Dates are `YYYY-MM-DD` strings. Get "today" from the configured `TZ`; don't convert through UTC.
- Never bind to `0.0.0.0` on the host or expose the app to the internet. Access without the VPN is not planned.
- `vite.config.ts` sets `DATA_DIR` to `./data/dev` for every Vite command, so none can open the real database. Don't make it configurable. `backup` and the `user:` commands use `DATA_DIR` from `.env`, which may hold real data; for development use the `dev:user:` commands, which always use `./data/dev`. Plain `user:create` applies migrations to that database. Messages that name a command get it from `scripts/command.ts`, so they suggest the matching one.
- Compose uses `DOCKER_DATA_DIR` and `DOCKER_BACKUP_DIR`, never `DATA_DIR` or `BACKUP_DIR`: those may be real data and its backups, and test backups would push out real ones. Never open a container's database from outside while it runs; use `docker compose exec app`.
- An older version starts without complaint on a database that a newer one migrated. Going back past a migration means restoring the backup too.
- `ADDRESS_HEADER` is safe only while Tailscale or Caddy, which replace the address a visitor sends, is the sole way in. `deploy/compose.caddy.yml` stops publishing the app's port, and `deploy/compose.yml` publishes it only on `127.0.0.1` for `tailscale serve`. With another way in, visitors could forge their address and get around the sign-in limit.
- `deploy/` is what people install. The files ship inside the app image, and `install.sh` and `update.sh` copy them from there. A new one must be added to the list in both scripts. Test them with `tests/install/test.sh`, only on a computer made for it.
- Servers follow one major version, from `BUDGET_VERSION` in their `.env`. A new major one must also be the default in `deploy/install.sh` and both Compose files, and its notes must tell people to change that setting.
- `release.yml` attaches `deploy/install.sh` to each GitHub release, which is where people download it. Don't rename or move it: the address on `main` must keep working too.
- `.dockerignore` lists what may enter the image. A new file the build or a script needs must be added there, and to the last stage of the `Dockerfile` if it is needed at runtime. The build reads `package.json` for the version in Menu.
- Never copy a live SQLite file. Use the backup script.
- Tests use their own temporary database, never `./data/budget.db`. Call `setUpDatabase(file)`; importing `db/index.ts` opens the real one.
- The app's starter set in `db/seed.ts` is neutral and has no budgets. Tests use the invented household in `tests/household.ts` instead: `useTestDatabase` and `tests/e2e/start.ts` load it. Never put real accounts, names or budgets in either.
- Migration `0002` is empty on purpose. Don't delete it: scripts count migrations.
- SQLite's `user_version` marks a database as seeded. Don't use it for anything else.
- Every route needs sign-in unless it is in `PUBLIC_ROUTES` in `src/hooks.server.ts`. Pages in `(app)` need a server `load`, or client-side navigation to them skips the session check.
- Code used by `scripts/` runs in plain Node: relative imports with `.ts`, and nothing from `$app` or `db/index.ts`.
- `/login` has `csr = false`. Client JavaScript there wipes a username typed before it starts.
- Don't give a `<details>` in a form `open={false}`: it closes one that was opened before scripts load. Leave `open` out, as `TransactionForm` does.
- In forms with client JavaScript, use `bind:value` on inputs, not `value=`. For a `<select>`, start the bound state as `undefined` and set `defaultValue`. Otherwise anything entered before scripts load is lost.
- A deleted user can still have a row in `users`. Look people up with `findUser` or `listUsers`, which skip them, and give any other query that decides who may sign in or act an `isNull(users.deletedAt)`. Only the names on audits and transactions include them. A new table of one person's own rows must be added to `PERSONAL_TABLES` in `auth/users.ts`; a test checks.
- Save transactions only through `services/transactions.ts`. It holds the rules that depend on a category's kind, which the database can't check. The one exception is `services/undo.ts`, which puts back a whole row after checking it with those rules.
- Every action that changes a transaction answers with `undoLog.add`, given a `snapshotOf` from before and after it. The layout's `BannerView` shows any answer that has `done`; the side panel hands its own to the same `Banner`. Answers with `message` are for `Notice`, on the page itself.
- `exportDatabase` must leave out everything that helps someone sign in. A new table or column that holds such a thing must be cleared there too. It needs `vacuum`, or the old values stay in the file.
- End-to-end tests run in parallel on one shared database (one per group with `npm run test:e2e`). A new Playwright project must be added to `GROUPS` in `tests/e2e/run-groups.ts` and the list in `.github/workflows/ci.yml` too. Give each its own descriptions and dates. Tests that add accounts or categories go in `settings.test.ts`, which runs after the rest because other tests check whole lists.
- The running total's starting balance is shared and carries into every later month. An end-to-end test that needs one enters it for its own month, and never before January 2029, where a test expects none. Only `audits.test.ts` enters one for the current month, so it runs after everything else.
- Each user has their own category order. Pages list categories with `listCategoriesFor`, and only `orderCategories` changes the order. Which list a category is in comes from `sectionOf` in `domain/month.ts`.
- The month page's cards are listed in `domain/page-sections.ts`. The pie's colors are a checked set in a fixed order; don't change them one at a time. The year chart has its own checked pair, in `IncomeExpensesChart.svelte`.
- Give `getYearSummary` or `summarizeYear` one year's transactions, never all of them: each month goes through the whole list.
- `HOME_SCREENS` in `domain/preferences.ts` is both the setting's choices and where `/` redirects.
- Save the starting balance only through `services/running-total.ts`. It takes unsigned amounts and gives them their sign, and records the date when an audit set it.
- An audit's figures come from `readAudit` in `src/lib/audit-form.ts`, for the page and the service alike. Its `seen` field stops a starting balance being accepted from figures that have changed; don't skip that check. Saved audits hold copies, never links to transactions or accounts.
- Don't use `<datalist>`: Chrome on Android can draw its list see-through, and a page can't style it. `DescriptionInput.svelte` draws its own, short enough to leave Save uncovered.
- Forms that must keep typed values submit through `FormSave` in `components/form-save.svelte.ts`. A successful save scrolls to the top of the page; pass `onSaved` to go back.
- `planTotals` in `domain/budgets.ts` is for the Plan Budget Amounts page only: it uses planned income in every month. The Month and Year pages use actual income once a month starts.
- Percent budgets work for expense and saving categories, never income. A monthly override can be a percent too: read `percentBp` before `amountCents`, and don't turn one into a set amount.
- Change accounts, categories and budgets only through their files in `services/`. They hold the locks on used ones, and remove budgets a category can no longer have.
- The `settings` names left in the code, such as `settings-forms.ts` and the Playwright group, are from before those pages were called Menu. They are only names.
- The desktop layout starts at Tailwind's `lg` (64rem, 1024 px). `SideMenu` and `BottomNav` are both always on the page, with one hidden by CSS, so neither may repeat an id or text that a phone test expects once. Desktop tests go in `desktop.test.ts`, with the user `max`.
- Most of the desktop layout is CSS. Where a page is built differently, ask `useWideWindow`; the server's first guess comes from the `wide` cookie. Without scripts, pages are the phone's.
- Filters in an address are defined once, in `src/lib/transaction-search.ts`, for the phone's Search, the desktop table, the links and the CSV. Several values are joined with commas. One that only the desktop sets goes in `DESKTOP_ONLY` in `TransactionFilters.svelte`, or the phone would drop it without saying so.
- `SidePanel` belongs to the layout, so its forms may post to another page than the one shown. They pass `inPlace`, which keeps the result away from that page's `form`. Anything that could replace its form must go through `SidePanel`, which asks before dropping changes.
- The panel holds a transaction's form or an expected one's (`PanelForm`). `savedId` is only for transactions: their ids and the expected ones' overlap.
- `/menu/accounts-categories` runs the same actions as the phone's two pages, from `account-actions.ts` and `category-actions.ts`, named `account-…` and `category-…`. Their results say which `list` they are about.
- Keys that open a dialog need `preventDefault`. Otherwise the same press of Escape closes it again.
- `/` only redirects to the person's home screen. Link to the month page as `/month`.
- `/overview` is Month and Year for a wide window, and `counterpart` in `src/lib/wide.ts` says which address replaces which. A change to what Month or Year shows usually belongs in Overview too. What can be saved on both is in `src/lib/server/month-actions.ts`.
- The `dark:` classes follow `data-theme` on `<html>`, set in `hooks.server.ts`. Don't use `prefers-color-scheme` directly.
- Show a surplus with `surplusOf`, never `surplusCents` alone: it adds Reimbursable unless that person switched it off. Get that choice from `countsReimbursable`, which is always true while that switch is hidden (`showReimbursableSwitch`).
- The Display page hides some fields on desktop with CSS only: a switch that isn't sent is saved as off. The quick choices under Display in the desktop's menu save through `saveQuickSwitch` and `saveCountReimbursable`, from any page.
- The running total's starting balance is carried by `startingBalance` in `domain/running-total.ts`, never stored. `getMonthStart` returns its parts because the Reimbursable switch changes the figure before it is saved.
- Offer a file to download only through `FileShare` in `components/file-share.svelte.ts`. In the app on an iPhone's home screen, an ordinary download replaces the app with iOS's view of the file, with no way back.
- What a tab remembers is in `src/lib/tab-memory.ts`. A new filter in an address must be listed there to be kept. In end-to-end tests, two clicks on one tab within `DOUBLE_TAP_MS` are a double tap. After `goto` or `reload`, wait for `networkidle` before a test relies on a remembered place: nothing is remembered until scripts start.
- When the Transactions page asks about a transaction just added (`match` or `repaid` in the address), leave `#t…` out of the address, as `placeOfAdded` does. Otherwise the page scrolls past the question. Playwright's `toBeVisible` doesn't notice that; use `toBeInViewport`.
- Expected transactions: only dates dealt with are stored, in `expected_outcomes`. Everything else comes from `openOccurrences` in `domain/expected.ts`. Expected figures are the usual calculations run again with those added (`getExpectedMonth`, `getExpectedYear`); never put them into the real figures, audits or exports. Enter, discard and match them only through `services/expected.ts`.
- Phones' safe areas need `viewport-fit=cover` in `app.html`: anything fixed to an edge of the screen must add `env(safe-area-inset-…)`.
- A new screen must be added to `SCREENS` in `tests/e2e/accessibility.test.ts`.
- `expected.test.ts` is its own Playwright group, because it turns the switch on for a shared user.
- The rule for what is still owed is in two places: `canBeReimbursed` in `domain/transactions.ts`, and `isOwed` in `services/transactions.ts` for SQL. Change both.
- What Display can show or hide is listed in `SHOW_SWITCHES` in `domain/preferences.ts`. `showExtraStats` is stored in the column `show_advanced_stats`, which was all of advanced mode before 1.3.0.
- `page_sections` and `year_sections` each hold both card order and which cards start open. Saving either must keep the other. Both go through `services/page-sections.ts`.
- Give a table `primaryKey({ autoIncrement: true })` if its rows can be deleted and forms send its id. Otherwise SQLite reuses a deleted newest id, and an old form changes the wrong row. `users` and `budgets` don't need it: no form sends a user's id, a user's row goes only when nothing refers to it, and budgets are found by year and category. Revisit that if either changes.
- Never let a migration rebuild `transactions` just to add a column. Write `ALTER TABLE ... ADD` with the check inside it, as `0012`, `0013` and `0016` do. `0019` does the same for `user_preferences`.
- Read new migrations before committing. When Drizzle rebuilds a table to add a column, its copy step wrongly selects that column from the old table; see `0005`.

## Version notes

- SvelteKit 3 config lives in `vite.config.ts`; there is no `svelte.config.js`. Import from `src/lib` as `#lib/file.ts`, with the extension, not `$lib`.
- `npm install <package>` can remove the generated `node_modules/$app` folder, which causes "`$app/tsconfig` not found" errors. `npm run check` and `npm run lint` recreate it.
- Stay on TypeScript 6.x until `typescript-eslint` supports 7.
- SvelteKit 3, Vite 8 and Vitest 5 are recent major versions. Check current docs rather than relying on memory.

- Environment variables are declared in `src/env.ts` and imported from `$app/env/private`. The `$env/*` modules are deprecated, and there is no `init` hook: startup code runs when `src/hooks.server.ts` imports `db/index.ts`, which skips the database when `building`.
- `use:` actions are deprecated in the installed Svelte. Enhance forms with `{@attach fromAction(enhance, () => submit)}`. The online docs show `{@attach enhance()}`, which SvelteKit 3.6.0 doesn't support yet.
- The image installs with `npm ci --ignore-scripts`. Otherwise npm tries to compile `better-sqlite3`, which ships its own binaries, and fails.
- `npm run dev` needs `SESSION_SECRET` in `.env`; the build doesn't.
- Drizzle is on stable 0.45 (Kit 0.31). Its website now documents the 1.0 release candidate, so check examples against the installed types.

## Commands

| Command | Purpose |
|---|---|
| `npm run dev` | Development server on `localhost:5173`, always with `./data/dev` |
| `npm run dev:load` | Replace `./data/dev` with the newest backup in `~/Documents/BudgetWebappBackups` |
| `npm run dev:user:create` | Create a user in `./data/dev`. Also `dev:user:list`, `dev:user:password` and `dev:user:delete` |
| `npm run build` | Production build in `build/` |
| `HOST=127.0.0.1 node --env-file=.env build` | Run the production build, on the `DATA_DIR` in `.env`, which may be **real** data, so set it. Without `HOST` it listens on `0.0.0.0` |
| `npm test` / `npm run test:watch` | Unit tests, once / on change |
| `npm run test:e2e` | All end-to-end tests, about twice as fast: builds once, then runs the five groups side by side, each with its own database |
| `npx playwright test` | End-to-end tests one group after another; builds the app first. Use it for a single file or test |
| `npm run check` / `npm run lint` | Types / formatting and lint |
| `npm run format` | Fix formatting |
| `npm run icons` | Make the home screen icons again from `static/icon.svg` |
| `npm run db:generate -- --name=what_changed` | Create a migration after a schema change |
| `npm run user:create` | Create a user in the `DATA_DIR` database |
| `npm run user:list` | List the users in the `DATA_DIR` database |
| `npm run user:password` | Set a new password for someone who forgot theirs |
| `npm run user:delete` | Delete a user. What they entered stays |
| `npm run backup` | Back up the `DATA_DIR` database to `BACKUP_DIR` |
| `docker compose up -d --build` | Run the production image on `localhost:3080`, with `./data/docker`. For development only: servers use `deploy/` |
| `docker compose exec app npm run user:create` | Run a `user:` command or `backup` in the container |
