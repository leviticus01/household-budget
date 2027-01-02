# Changelog

What changed in each version, newest first. The running version is at the bottom of **Menu**.

Versions follow [Semantic Versioning](https://semver.org), read this way for an app:

- **Major:** updating needs something done by hand, such as changing a setting or converting data, or the app is redesigned. Servers never move to one by themselves.
- **Minor:** new features, including database changes that apply themselves.
- **Patch:** bug fixes, and small changes that add no feature and don't change how anything works, such as moving a switch.

Before 1.0.0, a minor version may also need something done by hand. It says so here if it does. 1.0.0 is the version that meets the definition of done in [architecture.md](architecture.md).

**Changes the database** means: going back to an earlier version needs the backup that `update.sh` makes first.

## 2.1.1 (2027-01-02)

The database doesn't change.

### Fixed

- In the app on an iPhone's home screen, **Export CSV** and **Export database** no longer leave you on a screen with no way back. They open the share sheet, where you choose where the file goes, such as **Save to Files**. Other devices download files as before.

## 2.1.0 (2027-01-02)

The database doesn't change.

### Added

- **Undo**: after you add, edit, delete or tick a transaction, a banner says so for about 10 seconds and offers to undo it, even from another page. It also works for expected transactions you create, mark or discard. If someone has changed the same transaction since, it changes nothing and says so.
- **Export database**, under **Settings** in the menu, downloads a copy of the whole budget after you enter your password. Anyone who has the file can read your finances, so keep it private. Passwords are left out: after restoring it, each person needs a new one. Keep the server's own backups too.

### Changed

- **Menu** on a phone has the same headers as on a computer: **Budget**, **Manage** and **Settings**, with **About** below them.

## 2.0.0 (2027-01-01)

The app has a new layout for computers. Phones keep theirs. The database doesn't change.

**To update from 1.x:** in `.env` on the server, change `BUDGET_VERSION=1` to `BUDGET_VERSION=2`, then update as usual. Until you do, updates stay on 1.x.

### Added

- In a window at least 1024 pixels wide, the app has a menu on the left and uses the whole window. A narrower window shows the same pages as a phone.
- **Overview** puts the month and the year in one table, in place of the Month and Year pages. Click a figure for its transactions, or a category for its 12 months. The charts, accounts and a summary of each month are on the same page.
- **Transactions** is a table that starts with last month. Each column's heading sorts and filters it, by several values at once if you like.
- Transactions are added and edited in a panel on the right, without leaving the page. **Shift+N** opens it from anywhere, and **Save and add another** keeps the date and account.
- **Accounts & Categories** are side by side on one page. **Expected Transactions** are a table. **Audits** shows the list beside the open audit, and a new audit keeps its comparison in view.
- The arrow beside **Display** in the menu opens switches for charts, additional stats, names and **Count Reimbursable**, and a button to rearrange categories.

### Changed

- If **Count Reimbursable** is hidden on your phone, switching it off on a computer shows it on the phone again.

### Removed

- The addresses that started with `/settings`, from before 1.2.0, no longer work. The pages are under `/menu`.

### Fixed

- After you save an audit, the button says **Start an audit** again. It said **Continue your audit** with nothing left to continue.

## 1.3.0 (2027-01-01)

**Changes the database** (migration `0019`).

### Added

- Each transaction shows the name of the person who added it. To hide the names, switch off **Added by** in **Menu**, then **Display**.

### Changed

- **Advanced mode** in **Display** is now separate switches: **Charts**, **Additional stats**, **Rearrange button** and **Count Reimbursable switch**. Each says what it shows. If you had advanced mode off, all four start off.
- **Charts** also covers **Income and expenses** on the Year page, which always showed before. If you had advanced mode off, switch **Charts** on to see it again.

### Fixed

- **Monthly summary** on the Year page now says where the **Count Reimbursable** switch is: under **Other** on the Month page.

## 1.2.0 (2027-01-01)

The database doesn't change.

### Added

- When you add a repayment in Reimbursable, the app offers to tick the expense it paid back, which takes that expense off To-Do. It looks for the same amount in the same category. If several expenses match, it lists them all. Nothing is ticked unless you choose it.
- **User guide**, in Menu, opens the guide to the app on GitHub. It needs the internet.

### Changed

- The **Settings** tab is now **Menu**, in three groups: Finances, Settings and About. **Budgets** is now called **Plan Budget Amounts**, and **Password** is under **User**.
- The addresses of these pages start with `/menu` instead of `/settings`. Saved links to the old ones keep working until version 2.0.0.

### Fixed

- When the app asks whether a transaction you added is an expected one, the question is now on the screen. Before, the page could open further down, past it.

## 1.1.2 (2027-01-01)

Nothing in the app changes, and the database doesn't change either.

### Changed

- Each version now has its own page on GitHub, with these notes and the installer to download. The installer there has always passed every test first.

## 1.1.1 (2027-01-01)

The app itself works as before, and the database doesn't change.

### Fixed

- The installer stops if the server already runs Household Budget from another folder. Before, it could replace that app with an empty one. It now says where the other one is and what to do, and changes nothing.

## 1.1.0 (2026-12-30)

The first public version. Anyone can now install the app on their own Ubuntu server.

### Added

- An installer that sets up the app on a server and asks how to reach it: through Tailscale, or with your own domain. An update command backs up first, then installs the newest version.
- Guides for setting up, using and looking after the app.

### Changed

- A new budget starts with a few common accounts and categories, and no amounts. Budgets that already exist stay as they are.

## 1.0.1 (2026-12-30)

Nothing in the app changes. This version tests updating the server in its new setup.

## 1.0.0 (2026-12-29)

The first complete version: everything planned for it is done, and the server backs up the budget every week.

### Changed

- The number on **To-Do** counts everything on the list: pending transactions and Reimbursable expenses not yet paid back, as well as expected transactions that are due.
- While you type a description, suggestions that start with what you typed come first.
- **Add** is in the middle of the bottom bar.

### Fixed

- On Android, the list of suggested descriptions could be see-through, with the form showing behind it. The app now draws the list itself, always under the field.

## 0.14.0 (2026-12-26)

**Changes the database** (migration `0018`).

### Added

- **Expected transactions**, in Settings: a shared list of what repeats, such as rent, subscriptions, insurance and paychecks. Each person switches it on or off for themselves, and it starts off.
- While it is on, To-Do lists each one when its date arrives, to create, edit or discard. Month and Year show what is still expected in a lighter color on the bars, and where the running total and surplus should end. Real figures never change.
- Adding a transaction that looks like an expected one asks whether it is.
- The app can be put on a phone's home screen, where it is called Budget and has its own icon.

### Changed

- A category or account that an expected transaction uses can't be archived or deleted until that one is changed or deleted.
- On phones without a home button, the bottom bar stays clear of the edge of the screen.

## 0.13.0 (2026-12-26)

**Changes the database** (migration `0017`).

### Added

- Someone who has entered transactions can now be deleted, on the server with `npm run user:delete`. They can't sign in any more, but everything they entered stays, no figure changes, and their name still shows on audits they saved.
- A forgotten password can be replaced, on the server with `npm run user:password`.
- For testing on the Mac, `npm run dev:load` loads a copy of a server backup, and the `npm run dev:user:` commands manage the users in it.

### Changed

- The last person who can sign in can't be deleted.

## 0.12.0 (2026-12-25)

### Added

- The app now runs on the home server, at its own web address with an encrypted connection. It works on the home network, and anywhere else through the VPN. The Mac no longer has to be on.
- The server backs up the budget every Sunday at 3:00.

### Removed

- Opening the real budget from the Mac with `npm run start:real`, and the unencrypted connection for phones that came with it.

## 0.11.0 (2026-12-24)

### Added

- **Export CSV**, above the results of a search: downloads every transaction the search found, with its accounts and what it did to the running total.
- A range of dates in Search, under **Dates, amounts and status**. It replaces the month, and choosing a month clears it.

### Changed

- **All**, on the Transactions page, is now called **Recent**. It lists the same transactions as before.

## 0.10.0 (2026-12-24)

### Added

- Totals at the top of Budgets, in Settings: planned income, expenses, money set aside and what is left over, per month and per year.

## 0.9.0 (2026-12-24)

**Changes the database** (migrations `0015` and `0016`).

### Added

- Audits, in Settings: enter the real balances of your checking accounts and cards, add what is pending, and see whether the running total matches. If it doesn't, the audit suggests a new starting balance for the month, which you accept or decline. Saved audits are kept in a list.
- An unfinished audit is kept when you leave the page, until you save or discard it, sign out, close the app, or 24 hours pass without a change.
- What's new, in Settings: what changed in each version.

### Changed

- Transfers with external accounts change the running total. The surplus stays the same.
- The warning triangle beside the starting balance says whether the balance was entered or changed by an audit, and on what day.
- **Count Reimbursable** is now under Reimbursable, in the Other card.

## 0.8.0 (2026-12-23)

**Changes the database** (migrations `0013` and `0014`).

### Added

- Running total, at the top of the month's Overview: the money available, from a starting balance plus the surplus. The starting balance is entered once and carries from month to month. It can be corrected in any month, and a warning triangle shows when it differs from the one carried forward.
- Display can choose which of the Year page's cards start open, as for the Month page.
- The app runs in Docker on the Mac, as a test copy with its own data.

### Changed

- The Year to date card starts with the surplus.
- On the transaction form, Money back, Reimbursed, Pending and the notes are behind **More**, beside Save, so saving needs no scrolling.

### Removed

- Opening and expected ending balances for accounts. Accounts show only money in and out. Balances entered before stay in the database, unused, and aren't copied to the running total.

## 0.7.0 (2026-12-23)

**Changes the database** (migrations `0009` to `0012`).

### Added

- Reimbursable counts in the surplus, on the Month and Year pages. A switch on the Month page leaves it out.
- Transactions has three views: All, To-Do and Search. Search can also filter by amount, pending and reimbursed, and sort by date.
- Any transaction can be marked pending.
- The Year page shows the surplus to date and, in advanced mode, how much of the year has passed.
- The Year page's cards can be rearranged.
- "Show expenses as" in Display: $ left, $ spent or % used.
- Each tab reopens where it was left. A double tap goes back to its start, such as the current month.
- The version, at the bottom of Settings.

### Changed

- Advanced stats is now advanced mode. It also controls Rearrange and the Reimbursable switch.
- The This month tab is now called Month.
- The Year page leads with what is left of each budget. The percentage used is on the line below.

### Fixed

- A card payment starts with the card used last under To account, not From account.

## 0.6.0 (2026-12-23)

The first numbered version, with everything built before versions were kept: sign-in, transactions, the month and year pages, budgets, accounts and starting balances, settings, and backups by hand. It runs on the Mac, and on phones over the home Wi-Fi.
