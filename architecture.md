# Household Budget: architecture and project plan

This is the source of truth for scope, design and build order.
Items marked **[DEFAULT]** were chosen during planning and can be changed. Everything else comes from the original brief or was decided by the owner.

## 1. Scope

A small self-hosted web app that replaces a set of budget spreadsheets. The people in one household share one budget and see the same data.

- Version 1 is **manual entry only**. The schema leaves room for CSV or bank-sync imports, but neither is built now.
- It is a budget vs actual tool. It doesn't track account balances; the running total is one figure for the whole household. An audit takes the accounts' real balances to check that figure, and keeps them only as a record.
- **Out of scope:** bank sync, CSV import, net worth, sign-up page, several households in one running app, offline entry, cloud backup built into the app.
- The app serves one household. Running more on the same server, each in its own container, was shelved by the owner on 2026-12-29. See section 8.

## 2. Stack

| Area | Choice |
|---|---|
| Language | TypeScript **6.x**. Not 7 yet: `typescript-eslint` 8.77 requires `<6.1` |
| Runtime | Node.js 26 LTS, pinned in `.nvmrc` and `engines` |
| Framework | SvelteKit 3, Svelte 5, `@sveltejs/adapter-node` 6, Vite 8 |
| Database | SQLite through `better-sqlite3` 13, WAL mode, foreign keys on |
| ORM | Drizzle ORM with Drizzle Kit migrations |
| Styling | Tailwind CSS 4, mobile-first |
| Password hashing | argon2id through `@node-rs/argon2` **[DEFAULT]** |
| Tests | Vitest 5 (unit), Playwright (end-to-end) |
| Deployment | Docker Compose; Caddy for HTTPS |

Versions were checked on 2026-12-21. `better-sqlite3` 13 ships binaries for macOS arm64 and Linux x64 inside its npm package, so it should not need a compiler in the image.

## 3. Structure

```text
src/
  lib/
    domain/        Pure calculations: money, dates, month, year, running total. No DB or framework imports.
    server/
      db/          Schema, connection, migration runner, first-run seed
      export/      Builds the files to download
      services/    Queries, validation and writes
      auth/        Passwords, sessions, login rate limit
    components/    Shared UI, and the form submit handling
  routes/
    login/
    (app)/         Signed-in pages: month, year, overview (both, on desktop), transactions, menu
    export/        CSV download
    healthz/
  hooks.server.ts  Session check for every route except login, healthz and static assets
drizzle/           Generated migrations (committed)
scripts/           user-create, user-list, user-password, user-delete, backup, dev-load (restore steps are in docs/maintenance.md)
tests/e2e/         Playwright (unit tests sit beside the code in src/)
static/            PWA manifest and icons
caddy/             Dockerfile for Caddy with the DNS plugin
deploy/            What a server gets: install and update scripts, Compose files, Caddyfile
docs/              Setup guides, using the app, maintenance, development
Dockerfile  docker-compose.yml  .env.example  README.md
```

Data flow: route `load` or form action → service → database rows → pure `domain` function → page. All budget arithmetic lives in `domain`, so it can be tested without a database.

## 4. Data model

Money is integer cents. Dates are `YYYY-MM-DD` text. Percentages are integer basis points (10% = 1000).

| Table | Fields |
|---|---|
| `users` | id, username (unique), display_name, password_hash, created_at, deleted_at. `deleted_at` is empty for everyone who can sign in |
| `sessions` | token_hash, user_id, created_at, expires_at |
| `accounts` | id, name, provider, type (`checking`/`savings`/`credit`/`external`), owner_label, active, sort_order |
| `categories` | id, name, kind (`expense`/`income`/`transfer`/`card_payment`/`saving`), counts_toward_totals, sort_order, active; unique (kind, name) |
| `category_positions` | user_id, category_id, position; unique together. A user with no rows sees `categories.sort_order` |
| `page_sections` | user_id, section, position, starts_open; unique (user_id, section). The order of the month page's cards, and which start open. A user with no rows gets the usual order, all open |
| `year_sections` | user_id, section, position, starts_open; unique (user_id, section). The order of the year page's cards, and which start open. A user with no rows gets the usual order, all open |
| `user_preferences` | user_id, theme (`system`/`light`/`dark`), home_screen (`month`/`year`/`transactions`), expense_figure (`left`/`spent`/`used`), show_charts, show_advanced_stats (additional stats), show_rearrange, show_reimbursable_switch, show_added_by, count_reimbursable, show_expected. A user with no row gets the device's theme, the Month screen, expenses shown as what is left, everything Display can hide shown, Reimbursable counted in the surplus, and expected transactions off |
| `budgets` | id, year, category_id, rule (`fixed`/`percent_of_income`), amount_cents, percent_bp; unique (year, category_id) |
| `budget_overrides` | year, month, category_id, and either amount_cents or percent_bp; unique (year, month, category_id) |
| `transactions` | id, date, amount_cents, description, category_id, account_id, to_account_id (nullable), notes, reimbursed, pending, created_by, created_at, updated_at, external_id (nullable), source (`manual`/`csv`/`sync`) |
| `expected_transactions` | id, description, amount_cents, category_id, account_id, to_account_id (nullable), frequency (`weekly`/`biweekly`/`twice_monthly`/`monthly`/`quarterly`/`semiannual`/`annual`), first_date, second_day (only for `twice_monthly`), end_date (nullable), created_at, updated_at. Shared by the household |
| `expected_outcomes` | expected_id, date, transaction_id (nullable, unique), created_at; unique (expected_id, date). The dates already dealt with: entered as that transaction, or discarded when it is empty |
| `running_total_starts` | year, month, balance_cents, audit_date (nullable), updated_by, updated_at; unique (year, month). What the running total starts from, shared by the household |
| `audits` | id, date, start_cents (nullable), added_cents, new_start_cents (nullable), created_by, created_at. A finished audit: the month's starting balance and what the month had added to it, and the starting balance it was changed to, if it was |
| `audit_items` | audit_id, position, type (`balance`/`pending`), is_credit, label, detail, amount_cents; unique (audit_id, position). Copies of the balances and pending amounts an audit added up, so later changes never alter it |
| `starting_balances` | account_id, year, month, balance_cents, note, updated_by, updated_at; unique (account_id, year, month). **Unused.** Balances once entered per account, kept in case they are wanted again |

Indexes: transactions by date, (category_id, date), (account_id, date) and (to_account_id, date). `external_id` is unique per account when present.

### Transaction rules

A category's kind decides how it behaves, never its name, so names can be edited freely. `amount_cents` is positive in the category's normal direction. Negative means the reverse, such as a refund.

| Kind | `account_id` | `to_account_id` | External accounts | Effect of +$50 |
|---|---|---|---|---|
| expense | paid from | empty | no | account −50, spending +50 |
| income | paid into | empty | no | account +50, income +50 |
| transfer | from | required, different account | at most one side | from −50, to +50, budget totals unchanged |
| card_payment | from | required, different account | no | from −50, to +50, budget totals unchanged |
| saving | from | required, different account | exactly one side | to external: spending +50; from external: spending −50 |

- **External accounts** show where money went or came from, such as an IRA. They never appear in the accounts panel. Only transfers and savings can use them.
- **Moves between accounts are one row**, not a pair, so the two sides cannot drift apart. The row shows in both accounts. Their amounts must be positive; to reverse one, swap the accounts.
- **Savings and Investments** (kind `saving`) are money set aside in an external account. They have budgets and count as spending. Money coming back is subtracted from the category and is never income. Don't also enter a transfer for the same money.
- **Paychecks** are entered as take-home pay. 401k contributions taken out of them never reach a tracked account, so they aren't recorded.
- **Refunds** are negative expenses in the original category. The form has a "Money back" switch, so nobody types a minus sign. **[DEFAULT]**
- **Reimbursable** is an expense category that doesn't count toward totals. It can count in the surplus; see section 5. Record the repayment as money back in it, in the account that received the money, and tick the original as `reimbursed`. The tick is only a reminder and changes no amount. Adding a repayment offers to tick an expense it may have paid back: one in the same category, for exactly the same amount, on any date, and not ticked yet. All that match are listed, oldest first. It never ticks one by itself, and editing a repayment doesn't ask. Decided by the owner on 2027-01-01. A repayment never counts as income.
- **Pending** is a tick any transaction can have. It is only a reminder and changes no amount or total.
- **Editing:** either user can edit or delete any transaction. `created_by` keeps who entered it. A deleted transaction's id is never given to another one, so a form left open on it can't save over a later one.
- **Undo:** decided by the owner on 2027-01-02. A banner says what was just done and offers to undo it, for adding, editing and deleting a transaction, entering, marking or discarding an expected one, and the ticks in To-Do. Nothing else has it. The banner stays about 10 seconds, longer while it is pointed at or has the keyboard, and while pages change. A new action replaces it.
  - Undoing puts back everything as it was, under the same id, or changes nothing. It is refused if that transaction or expected date has been changed since, by anyone, or if its category or account no longer fits.
  - Only the person who did something can undo it, once. The server keeps what that needs in memory for 15 minutes, so a restart forgets it. **[DEFAULT]**
- **Account balances** aren't tracked for any account. The accounts panel shows only money in and out. The owner removed them on 2026-12-23, for now.
- **Negative starting balance:** nobody types a minus sign. A switch marks it as below zero.

### Expected transactions

Decided by the owner on 2026-12-26. A household list of transactions that repeat, such as rent, subscriptions and paychecks. Each person has their own switch, which starts off. With it off, nothing shows outside the list's own page in Menu.

- They can use any kind of category, with the same account rules as a transaction. Amounts are always positive.
- **Repeats:** weekly, every 2 weeks, twice a month, monthly, every 3 or 6 months, or yearly, with an optional last date. A day that a month doesn't have falls on its last day.
- **Dates are worked out, not stored.** Only dates that have been dealt with have a row, in `expected_outcomes`. Every other date up to the last one is open.
- **To-Do** lists each open date once it arrives. Create enters it at once with the saved amount and that date. Edit opens it in the form first. Discard skips that date only, and can be undone.
- An open date stays in To-Do, and counts in its own month's expected figures, until it is dealt with. Dates that pass while the switch is off are waiting when it is turned on.
- **Matching:** saving a new transaction asks whether it is an expected one if the category and accounts are the same, its date is at most 7 days from an open date, and either the description is the same or the amount is within 10%. It never marks one by itself.
- Deleting the transaction opens its date again.
- A change to the list affects open dates only. A changed schedule starts from the next date entered, which can be at most 31 days ago. **[DEFAULT]**
- Expected transactions keep a category or account in use: neither can be archived or deleted, and its type is locked, until they are changed or deleted. **[DEFAULT]**
- Audits, the pie chart, the year chart, Search and the CSV use real transactions only.

### Archive and delete

- A deleted account's or category's id is never used again, so a form left open on it can't change a later one.
- An account with transactions is archived: hidden from forms and dashboards, history kept. An unused one can be deleted. Transactions in either account column count as use.
- An account's name, provider and owner can always change. Its type is locked once it has a transaction, except that checking and savings can be swapped, because they behave the same.
- Categories follow the same archive and delete rule. A category's kind, and whether it counts toward totals, are locked once used.
- Changing the kind of an unused category removes the budgets it can no longer have: all of them if it stops counting, percentages if it becomes income. **[DEFAULT]**
- Category names ignore upper and lower case when checked for duplicates within a kind. **[DEFAULT]**
- Archived categories still appear in any period where they have activity, so totals always reconcile. **[DEFAULT]**

### Starter set (first run only)

A new database gets a few common accounts and categories, to rename, add to or delete in Menu. It has no budgets, because nobody else's amounts would fit. The list is in `db/seed.ts`.

- **Accounts:** a checking account, a credit card, and external accounts for savings and investments.
- **Categories:** common expenses and income, and one or more of each other kind, so that every kind of transaction can be entered at once. Forms and screens show three groups that follow from the kind: counted expenses, income, and everything else under Other.

Tests start from an invented household with budgets, in `tests/household.ts`.

## 5. Calculations

All of these need unit tests.

### Month

- **Actual** = sum of the category's transactions that month, across all accounts. For a saving category, money sent to external accounts minus money that came back.
- **Planned** = that month's override if present, otherwise the year's budget. Either can be a set amount, or a percent × that month's actual counted income, rounded to the nearest cent. No budget row means $0. A percent budget is never below $0, even if that month's income is negative. In a future month, a percent budget uses planned income instead, on the month screen as well as the year view.
- **Archived categories** appear only in months with activity, and their budget counts only in those months. Month and year totals therefore always match the rows shown.
- **Remaining** = planned − actual.
- **Totals** include only categories with `counts_toward_totals`. The others are listed separately. Expense totals include saving categories, which are listed under Other.
- **Income** shows planned, actual and difference per category and in total. Difference = actual − planned, so positive means extra income.
- **Budget limits:** budgets and overrides can't be negative. Percent budgets are 0–100% and never for income.
- **Surplus** = actual counted income − actual counted expenses + net Reimbursable (money paid back − money paid out), for every uncounted expense category. It counts both ways, so a cost and its repayment cancel out even in different months. Each person can switch the Reimbursable part off, and it starts on. While that switch is hidden in Display it always counts, so a hidden switch never changes a figure. It never changes income, expense totals or percent budgets. Decided by the owner on 2026-12-23.

### Running total

The owner's figure for money available to spend, decided on 2026-12-23.

- **Running total** = the month's starting balance + its surplus as shown + net external transfers, so it follows the Reimbursable switch.
- **Starting balance** = the balance entered for that month if there is one, otherwise the previous month's running total. This carries across years, and counts Reimbursable whenever the surplus shown does.
- Before the first entered balance, show "not set" rather than assuming $0. **[DEFAULT]**
- Say when the starting balance is carried forward. When an entered one differs from the carried figure, show a warning triangle that opens to say "Entered" and by how much. A balance set by an audit always has the triangle, which says "Changed by audit on" and the date instead. Entering one by hand replaces that.
- An entered balance can be removed, which returns that month to the carried figure, or to "not set".
- **Net external transfers** = transfers in from external accounts − transfers out to them, in `transfer` categories only. They never change the surplus. Money set aside under a `saving` category is already in the surplus, so it isn't counted again. Overview shows the figure when it isn't $0.
- It belongs to no account. Card payments, and transfers between accounts that aren't external, don't change it.

### Expected figures

Shown beside the real figures, never in place of them, while the person's switch is on.

- They are the same calculations run again with every open expected date added to the real transactions.
- **Expected** for a category = its total with them − its total without. The amount left after uses the budget that income would then give, so a percent budget is compared with 10% of the income expected too.
- **Expected at month end** = the running total worked out the same way. It carries into later months, so March includes what January and February still expect. Open dates before an entered starting balance's month don't count, because that balance replaces them. It knows only what is on the list, so everyday spending is missing from it.
- **Year:** the expected part is everything still to come this year, which includes real transactions dated after today. The ahead and behind status, percent used and averages use real transactions only.
- **Bars** show the expected part after the real part, in a lighter green, or a light red if it would go over budget.

### Audit

Checks the running total against the real accounts. Decided by the owner on 2026-12-24.

- **Actual** = checking balances − credit card balances owed + pending amounts. Every active account that isn't external is included, and savings accounts count with checking.
- **Pending amounts follow the money:** in adds, out subtracts, on both kinds of account. They come from transactions or are typed as amounts. A card payment can be added for either account, because only one may still be waiting for it.
- It offers transactions up to the end of the current month: those marked pending or dated after today first, then the rest since the start of last month. Later months aren't in the running total being checked.
- **Difference** = actual − the current month's running total, which always counts Reimbursable, whatever that person's switch says, because the real accounts do.
- **Suggested starting balance** = the month's starting balance + the difference. With no starting balance yet, it is actual − what the month has added.
- Accepting it takes effect only when the audit is saved, and saving is refused if the figures have changed since they were shown. Discarding changes nothing.
- An unfinished audit stays in that browser when the page is left. It is forgotten on saving, discarding, signing out, closing the app, or after 24 hours without a change **[DEFAULT]**. If its figures changed meanwhile, the accept or decline choice is cleared.
- Deleting a saved audit leaves the starting balance as it is.

### Year

- **Category grid:** spent and remaining per month, annual budget (sum of 12 monthly plans), spent to date, percent used, average per elapsed month, annual remaining (annual budget − spent to date).
- **Income categories** have the same rows. They show received instead of spent, and difference (actual − planned) instead of remaining.
- **Monthly summary:** planned and actual income and expenses, and surplus.
- **Percent budgets in future months** use planned income, since actual income is still zero. Current and past months use actual income. **[DEFAULT]**
- **Average per elapsed month** counts the current month as one full month, so early-month averages aren't inflated. **[DEFAULT]**
- **Planned to date** = full plans for past months + current month's plan × days elapsed ÷ days in month. Today counts as elapsed.
- Percent budgets are not prorated in the current month, because they already follow income received to date. **[DEFAULT]** A set amount that overrides one is prorated like a fixed budget.
- **Surplus to date** = the surplus of every elapsed month added together, by the same rule as a month's.
- **Year passed** = day of the year ÷ days in the year, to one decimal. Today counts as passed. Shown for the current year only.
- **Year-to-date labels** never mix signs. Income at or above plan is "ahead"; expenses at or below plan are "ahead", so exactly on plan reads "Ahead: $0 under planned spending". Each label includes the amount, e.g. "Behind: $320 over planned spending".
- **Transactions dated after today** count toward their month's actuals right away, but stay out of every year-to-date figure (spent to date, percent used, average, annual remaining, surplus, status) until their date arrives.
- Past years count as fully elapsed; future years as not started.

Known effect of day-based proration: large bills paid on the 1st, such as rent, make expenses look behind early in the month, then even out.

"Today" uses the `TZ` setting, `America/Chicago` by default. **[DEFAULT]**

## 6. Screens

1. **Login.**
2. **Month (`/month`):** month picker; categories with planned, actual, remaining and progress bar, with over-budget obvious; income; running total and surplus; uncounted categories shown separately; accounts panel with each account's money in and out. The running total's starting balance is edited in Overview. Tapping a category lists its transactions. Overview, Expenses, Income, Other and Accounts each collapse, and all start open. The cards can be dragged into a different order, and so can categories within their list. Each user has their own order; the category order is used in every list. Overview has a pie chart of counted spending: the five largest categories, then everything else. Each category shows its actual as a percentage of that month's actual counted income, or nothing while there is none. A switch under Reimbursable, in Other, chooses whether the surplus counts it. It is saved per person, and the Year page's surplus follows it.
3. **Add/edit transaction:** amount, date (today by default), description, category, account, notes. Money back, reimbursed, pending and notes are behind a More button beside Save, so that saving needs no scrolling; it opens by itself when an edited transaction uses any of them. Remembers the last-used account per device. For a card payment, a last-used card fills "To account" instead of "From account". Description offers ones used before, in a list the app draws itself because Chrome on Android can draw a `<datalist>` without a background, and suggests the category last used with it. Categories that move money reveal a "To account" field, and only accounts that suit the category are offered.
4. **Transactions:** three views, all with inline edit, and delete with confirmation. Each transaction has a tag with the display name of whoever entered it, unless switched off in Display.
   - **Recent:** newest first, from the start of last month on, with a button that adds the next earlier month in use.
   - **To-Do:** pending transactions, and expenses in Reimbursable that aren't ticked as reimbursed, of any date. A repayment is never listed. Its ticks save at once and can be undone. The tab shows how many things are listed, open expected transactions included for whoever has them on.
   - **Desktop:** one table in place of Recent and Search, decided by the owner on 2027-01-01. It opens with last month's first day as its first date, shown as a filter that can be removed. Each column's heading sorts and filters. Several values in one column find any of them, and filters in different columns combine. The filters in use are listed above the table, each with a way to remove it. Below it are how many match, what came in, what went out, and the CSV. Moves between accounts are in neither figure. To-Do is a second view, with its ticks in the table. If the window is then made narrower, Search keeps filters it has no field for and names them. **[DEFAULT]**
   - **Search:** filter by text, month (all by default), account, category, range of dates, smallest and largest amount, pending and reimbursed; sort by date either way. Amounts compare by size, so money back matches too. A range of dates replaces the month, and choosing a month clears the dates. **[DEFAULT]** An address with filters but no `view` opens Search.
5. **Year:** year picker, category grid, monthly income vs expenses chart, year-to-date status, which leads with the surplus to date. Each category is a row with its annual budget, spent to date and percent used; tapping it opens its 12 months and the other figures, so nothing scrolls sideways. The cards can be dragged into a different order, which each user has for themselves. Each collapses, and all start open unless changed in Display. The chart's card can be hidden in Display.
6. **Menu (`/menu`):** decided by the owner on 2027-01-01, when it replaced Settings. Four groups, which since 2.1.0 match the desktop's menu, decided by the owner on 2027-01-02: Budget (Audits, Expected Transactions), Manage (Accounts, Categories, Plan Budget Amounts), Settings (Display, User, which has only the password for now, and Export database) and About (What's new, and User guide, which opens `docs/using.md` on GitHub for the running version). The version is at the bottom. The pages were at `/settings` before 1.2.0. Those addresses stopped working in 2.0.0.
   - Plan Budget Amounts has budgets and monthly overrides by year, and "copy last year's budgets". Copying brings rules and planned income, not monthly overrides. It never replaces a budget already entered for the new year, and skips archived categories. **[DEFAULT]**
   - Changing a budget offers two choices each time: the whole year, or from a chosen month on. The second keeps earlier months as they were by saving their old budget as monthly overrides. A percent is kept as a percent, so those months still follow income if an old paycheck is corrected. With either choice, months that already have an override keep it.
   - Plan Budget Amounts shows the year's planned income, expenses and money set aside, per month and per year, and what is left over: income − expenses − money set aside. Percent budgets use planned income for every month there, past ones too, because it is the plan; the Year screen uses actual income once a month starts. The monthly figure leaves out monthly overrides, and the annual one adds up all 12 months with them. Archived categories are left out. **[DEFAULT]**
   - The running total's starting balance is entered on the Month screen, in Overview. An audit can also change the current month's.
   - Audits lists the saved ones, newest first. Each opens to its balances, pending amounts, difference and what was decided, and can be deleted but not edited.
   - Display is set per person, not per device: theme, home screen, how expenses are shown, what to show or hide, and which cards start open on the Month and Year screens.
   - `/` opens the chosen home screen, Month unless changed. The choices are Month, Year and Transactions.
   - "Show expenses as" picks the main figure beside each expense, saving category and spending total on the Month and Year screens: $ left (the default), $ spent or % used. The line below it gives the other figures. Income isn't affected.
   - Five switches choose what to show, decided by the owner on 2027-01-01, when they replaced advanced mode. All start on. Whoever had advanced mode off keeps the first four off.
     - Charts: the month page's pie chart and the year page's Income and expenses card.
     - Additional stats: each category's share of income on the Month screen, and on the Year screen how much of the current year has passed beside the percentages of its plan.
     - Rearrange button: on the Month and Year screens. Hiding it keeps the saved order.
     - Count Reimbursable switch: the one that leaves Reimbursable out of the surplus. While it is hidden, Reimbursable always counts. No other switch changes a figure.
     - Added by: the name tag on each transaction.
   - What's new shows the notes for each version, read from `CHANGELOG.md` when the app is built. The line about database changes is left out.
7. **Export:** transactions as CSV, from Search. **Export database**, under Settings in Menu, downloads a copy of the whole database, decided by the owner on 2027-01-02 in place of the decision of 2026-12-26 against it. It asks for the person's password each time, so a device left signed in isn't enough. The copy has no sessions, and every password in it is replaced by a random one nobody knows, so each person needs `user:password` after it is restored. It is an extra copy beside the backups in section 9, never in place of them. The CSV holds everything the search found, so an empty search exports all of them. Each row has what the transaction did to the running total, as that person's Reimbursable switch counts it, but no balance: a balance would jump wherever the search leaves something out. In the app on an iPhone's home screen, both files go through the share sheet, because a download there leaves no way back to the app. **[DEFAULT]**

**Desktop layout:** decided by the owner on 2027-01-01, for 2.0.0. It applies to windows from 1024 px wide; anything narrower keeps the phone layout. The header has Add on the left, the app's name in the middle, and the person's name and Sign out on the right. A menu stays along the left side in three sections, Budget, Manage and Settings, with the version, the guide and What's new below them. An item reopens where it was left, and choosing the one already open goes to its start.

**Overview (`/overview`)** takes the place of Month and Year on desktop, decided by the owner on 2027-01-01. Those addresses lead to it in a wide window, and it leads back to them in a narrow one. The home screen setting follows that.

- One month picker sets everything. The year's figures are always the year to date, whichever month is shown.
- On top: the running total, where the starting balance is edited, the month's surplus, the year's surplus to date with its status, and how much of the year has passed.
- One table has each category once, with its month and its year side by side, in the order Expenses, Set aside, Total spending, Income, Not counted. A figure opens its transactions. A category opens to its 12 months.
- Beside the table, or below it in a smaller window: the pie chart, the year chart and the accounts. Under it: a summary of the 12 months.
- Expected figures have a column of their own while the person's switch is on.
- The layout is fixed. Only categories can be rearranged, in the order the phone uses too.
- An arrow beside Display in the menu opens quick choices that work from any page, decided by the owner on 2027-01-01: switches for Charts, Additional stats, Added by and Count Reimbursable, each saved at once, and a button that starts rearranging. Overview has neither the Reimbursable switch nor a Rearrange button of its own, only Done while rearranging.
- On desktop, the Display page leaves out "Show expenses as", which cards start open, the Rearrange button and the Count Reimbursable switch, which are for the phone's pages. Overview always shows every figure, and the other two are always in the menu. Saving there keeps the phone's choices.
- The phone can hide its Count Reimbursable switch, and Reimbursable then always counts. Turning it off in the desktop's menu shows the phone's switch again, so that both have the same surplus.

Transactions are added and edited in a panel on the right, decided by the owner on 2027-01-01. Add opens it over any screen, which stays where it is and shows the new figures after a save. The panel stays open, with what was typed, when the page changes. It asks before dropping changes, and asks there whether a new transaction is an expected one or paid back an expense. Save and add another keeps the date and account. Shift+N opens it too, chosen by the owner on 2027-01-01, except while typing in a field. It can't be switched off or changed, which WCAG 2.1.4 asks of shortcuts made of a letter, so it could go off by accident for someone who uses speech input.

The Menu pages on desktop, decided by the owner on 2027-01-01:

- **Accounts & Categories (`/menu/accounts-categories`)** has both lists side by side, each with its own Add button and messages. The phone's two addresses lead to it in a wide window, but only on the way in, so that a window that grows never loses what was typed.
- **Expected Transactions** is a table, soonest first and the finished ones last. Adding and editing happen in the side panel, with the same care for unsaved changes as a transaction.
- **Audits** keeps the list beside the open audit, which starts as the newest. In a new audit, the comparison and the decision stay in view beside the steps.
- Plan Budget Amounts, Display, User and What's new are the phone's pages. The first three have lower rows, fields and switches, to match the rest of the desktop layout.

A cookie, `wide`, says whether the browser's window last had the desktop layout, so that the server can build the right one. A browser's first visit may show the phone layout for a moment.

On phones, navigation is a bar of tabs along the bottom with a prominent Add button. Each tab appears when its screen is built. A tab reopens where it was left, and a double tap goes to its start, such as the current month. The browser remembers this until the app is closed or the person signs out.

It installs to the home screen through a manifest and icons, under the name "Budget". The icon is a pie chart in the green of the dark theme until the owner supplies one. There is no service worker, decided by the owner on 2026-12-26: installing doesn't need one. If one is ever added, it must cache static assets only, never pages containing financial data.

## 7. Security

- No public exposure or port forwarding: Tailscale, or the home LAN and a VPN, only.
- Random session tokens in HTTP-only, SameSite=Lax cookies. The database stores only an HMAC of the token, keyed with `SESSION_SECRET`.
- Sessions last 90 days and are renewed by use, so only a device left unused for 90 days must sign in again.
- Cookies are `Secure` whenever `ORIGIN` is HTTPS. The app refuses to start with an HTTP `ORIGIN` other than localhost. **[DEFAULT]**
- SvelteKit's origin check for CSRF; login attempts rate-limited by username and client address, trusting the forwarded address only from Tailscale or Caddy. Failures count against the username and address together, so one person's mistakes never block the other. After 5 failures within 15 minutes, that pair is refused until 15 minutes after the 5th. The count is kept in memory, so a restart clears it.
- Usernames ignore upper and lower case. **[DEFAULT]**
- Changing a password asks for the current one and signs out that user's other sessions. Wrong guesses at the current password are limited like sign-ins. **[DEFAULT]**
- Parameterized queries only. No secrets in git.
- Users are created only by `npm run user:create`, which prompts for the password. Passwords need at least 8 characters, with no other rules.
- Users are deleted only by `npm run user:delete`. Shared records always keep who entered them; see "Deleting a user" below.
- A forgotten password is replaced only by `npm run user:password`, which doesn't ask for the old one and signs that person out everywhere. Whoever can run it can already open the database. **[DEFAULT]**
- The database download asks for the password again, with the same limit on wrong ones as changing it, and leaves out password hashes and sessions. Anyone who has the file can still read the finances in it. CSV cells are escaped against spreadsheet formulas. **[DEFAULT]**

### Deleting a user

Decided by the owner on 2026-12-26. Someone no shared record names is removed completely. Otherwise their row in `users` stays, closed for good, because transactions, starting balances and audits point at it. No shared record or figure changes.

- `deleted_at` is set, the password becomes a random one nobody knows, and the username becomes `deleted user <id>`, which frees the old one. Sign-in and `user:create` refuse usernames with spaces, so no one can use that name.
- Their sessions, preferences and ordering are deleted.
- Their display name stays on the audits they saved and the transactions they entered, as the household's history. Nothing else shows it, except `user:list`.
- The last person who can sign in can't be deleted.
- Not done, on purpose: giving the records to the other person would make the history false, and an empty `created_by` would mean rebuilding `transactions`.

### Not planned: access without the VPN

Shelved by the owner on 2026-12-29, for the time being. Don't work on it unless the owner brings it back. If they do, these conditions come before the app can be reached from the internet:

- Choose how. Recommended, not yet decided: Cloudflare Tunnel with Cloudflare Access, which checks each person's email before anything reaches the server and opens no router ports. Cloudflare can then see the traffic. The alternative is opening port 443 to Caddy, which puts the login page in front of everyone.
- Do a security review of the app and the deployment.
- Strengthen the sign-in limit. It counts failures per username and address, so someone with many addresses can keep guessing. It must also get the visitor's real address through whichever proxy is used, without letting visitors forge it.
- Reconsider the 8-character password minimum, and add two-step sign-in. Two-step sign-in is essential if the port is opened directly.
- Have a routine for security updates, and a way to notice repeated failed sign-ins.

### Not planned: an MCP server for assistants

Shelved by the owner on 2027-01-02, because it needs a public address. The idea was to enter transactions by talking to Claude or Gemini. Don't work on it unless the owner brings it back. What was found then, to check again first:

- Both call MCP servers from their own clouds, so the VPN on a phone doesn't help. Claude needs port 443, and its tunnel for private servers isn't offered on personal plans.
- Voice was unproven. Claude's help says connected tools work by voice, but users reported custom ones missing or incomplete. Google's help didn't mention voice. Test this first, with a throwaway server and invented data, away from any real server.
- Claude accepts an API key or OAuth. Gemini appears to need OAuth, which is the largest single piece of work.

The design suggested, not decided:

- **One door:** a Cloudflare Tunnel on a second hostname that forwards only `/mcp`, off by default, with everything else still private. The app must not trust the forwarded address there, or the sign-in limit could be got around. Cloudflare can see the traffic, and the assistant sees account and category names and whatever is entered.
- **Keys:** one or more for each person, made in Menu after entering the password, stored only as a hash, valid only for `/mcp`, and left out of the database download.
- **Four tools:** list the choices, add a transaction, list recent entries, and undo the last one. Saving goes through `services/transactions.ts`, and a likely duplicate is refused unless confirmed.
- **Marking entries:** in a table of their own. A new value for `source` would mean rebuilding `transactions`.

Without a public address, an iPhone Shortcut could send dictated text to the app over the VPN. That isn't planned either.

## 8. Deployment

Development is on a Mac, where `npm run dev` always uses `./data/dev`. Production is any Ubuntu server, Intel or ARM.

```text
Tailscale:   phone ── tailnet ──> tailscale serve (HTTPS) ──> 127.0.0.1:3080 ──> app ──> /data/budget.db
Own domain:  phone ── LAN or VPN ──> Caddy (HTTPS, HOST_BIND:HOST_PORT) ──> app:3080 ──> /data/budget.db
```

Decided by the owner on 2026-12-30. `deploy/` holds what a server needs; nothing is built there and no code is cloned.

- **App image:** multi-stage, `node:26-bookworm-slim`, non-root, `/data` bind mount, `/healthz` healthcheck, `restart: unless-stopped`. Migrations run on start; the seed runs only on a new database.
- **Publishing:** GitHub Actions publishes the app and Caddy for Intel and ARM when a version tag is pushed. `BUDGET_VERSION=2` in `.env` follows the newest 2.x, so an update never crosses a major version by itself.
- **Installer:** once both images are out, the same workflow creates a GitHub release with the version's part of `CHANGELOG.md` and `deploy/install.sh` attached. `releases/latest/download/install.sh` is therefore always a tested, published version, which the file on `main` may not be. `deploy/install.sh` stays where it is, because people may have saved its address on `main`. Decided by the owner on 2027-01-01.
- **Files:** `compose.yml`, `compose.caddy.yml`, `Caddyfile` and `update.sh` ship inside the app image, so they always match the app. `install.sh` and `update.sh` copy them to `/opt/household-budget`, beside `.env`, `data/` and `backups/`.
- **One setup per server:** the Compose project is always `household-budget`. `install.sh` stops, before changing anything, if that project already has containers, running or stopped, from another folder. Otherwise it would replace them. Someone who moves the folder is stopped too, and removing the containers with `docker compose -p household-budget down` fixes it.
- **Two ways in, neither open to the internet:** Tailscale Serve (the default), which needs no domain, or Caddy with a domain at Cloudflare. With Caddy, the installer accepts only a private address of the server.
- **App port:** with Tailscale, published only on `127.0.0.1`. With Caddy it isn't published. Tailscale and Caddy both replace any `X-Forwarded-For` a visitor sends, so `ADDRESS_HEADER` is safe.
- **Certificate with Caddy:** Let's Encrypt through a DNS challenge, so nothing has to be reachable from the internet, and port 80 isn't needed. `caddy/Dockerfile` adds the Cloudflare plugin. Its token is limited to one zone, with Zone Read and DNS Edit. The DNS record must be "DNS only", because Cloudflare can't reach a LAN address.
- **Address:** `ORIGIN` must match what people type exactly.
- **Updates:** by hand with `update.sh`, which backs up first and stops if the backup fails.
- **US dollars only**, for now.

`docker-compose.yml` in the main folder is only for running the image during development. It keeps its data in `DOCKER_DATA_DIR` and `DOCKER_BACKUP_DIR`, `./data/docker` and `./backups/docker` unless set, apart from `DATA_DIR` and `BACKUP_DIR`. **[DEFAULT]**

### Not planned: several households

Shelved by the owner on 2026-12-29, for the time being: one installation serves one household. If this comes back, the design is one container per household, rather than one app that opens several databases, so that a fault can't show one household another's data. Each would need its own subdomain, never just its own port: cookies ignore the port, so households would sign each other out.

## 9. Backups

- `scripts/backup.sh` uses SQLite online backup, never a plain copy of a live file. It runs `scripts/backup.ts` in Node, so it doesn't need the `sqlite3` command. It timestamps each backup, checks it, keeps the newest 30, and writes to `BACKUP_DIR`.
- The installer offers a weekly backup, on Sundays at 3:00, and `docs/maintenance.md` has the restore steps. Copies off the server are made by hand.

## 10. Build phases

Each phase ends with passing tests, an updated README and `CLAUDE.md`, and git commits. The owner chose to finish Settings and Year before deploying.

| Phase | Deliverable | Done when |
|---|---|---|
| 0. Scaffold | Git, SvelteKit, Tailwind, linting, test runners, `.env.example`, README | Dev server and sample tests run |
| 1. Data and calculations | Schema, migrations, seed, all `domain` functions | Every rule in section 5 is tested, including edge cases |
| 2. Login | User script, sessions, rate limit, route protection, app layout | Both users can sign in; signed-out access is refused |
| 3. Transactions | Add/edit form, list, filters, transfers, money back, autocomplete | Entry works on a phone-sized screen; end-to-end test passes |
| 4. This month | Home screen, accounts panel without external accounts, starting balances | Adding a transaction updates the dashboard in an end-to-end test |
| 5. Settings | Accounts (external ones too), categories, budgets, overrides, which month sections start open, password | Everything seeded can be managed in the UI |
| 6. Year | Grid, chart, year-to-date | Figures match hand-checked examples |
| 7. Deploy and backups | Docker, Compose, Caddy, backup and restore | App runs over HTTPS on LAN and VPN; restore tested |
| 8. Finish | CSV export, home screen install, accessibility and mobile pass | Definition of done is met |

### Definition of done for version 1

- `npm run dev` works on the Mac; `npm test` and `npx playwright test` pass.
- `docker compose up` runs the production image on the Mac, and data survives restarts.
- The README covers creating both users, setting the starting balance, deploying, LAN and WireGuard access, backup and restore.
