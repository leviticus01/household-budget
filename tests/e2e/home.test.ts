import { expect, test, type Page } from '@playwright/test';
import { DOUBLE_TAP_MS } from '../../src/lib/tab-memory.ts';
import { add, delayScripts, field, overflow, rearrange, row, save } from './helpers.ts';
import { drew, sam, signIn } from './users.ts';

test('login and home pages load and fit a phone screen', async ({ page }) => {
	await page.goto('/login');
	await expect(page).toHaveTitle('Sign in · Household Budget');
	expect(await overflow(page)).toBe(0);

	await signIn(page);
	await expect(page).toHaveTitle('Household Budget');
	await expect(page.getByRole('heading', { level: 1, name: 'This month' })).toBeVisible();
	expect(await overflow(page)).toBe(0);
});

// Transactions are shared, so each test below uses a month that no other test adds to. So is the
// running total's starting balance, which carries into every later month: only the test in January
// 2029 may expect none before it, and the others that need one enter it for their own month.

const summary = (page: Page) => page.getByRole('region', { name: 'Overview' });
const group = (page: Page, name: string) => page.getByRole('region', { name, exact: true });
const runningTotal = (page: Page) =>
	summary(page).getByText('Running total', { exact: true }).locator('+ p');
const start = (page: Page) => page.locator('#running-total');
const editStart = (page: Page) => start(page).getByRole('link', { name: 'Edit starting balance' });
const month = (page: Page) => page.getByRole('combobox', { name: 'Month' });
const panel = (page: Page) => group(page, 'Accounts');
const account = (page: Page, name: string) =>
	panel(page)
		.getByRole('listitem')
		.filter({ has: page.getByRole('heading', { name, exact: true }) });

test('adding a transaction updates the dashboard', async ({ page }) => {
	await signIn(page);
	await page.goto('/month?month=2027-12');
	const health = group(page, 'Expenses').getByRole('link', { name: 'Health' });
	await expect(health).toContainText('$100 left');
	await expect(health).toContainText('$0 of $100 spent');

	const shared = { category: 'Health', account: 'Northbank', date: '2027-12-05' };
	await add(page, { ...shared, amount: '60', description: 'Dashboard dentist' });
	await page.goto('/month?month=2027-12');
	await expect(health).toContainText('$40 left');
	await expect(health).toContainText('$60 of $100 spent');
	await expect(summary(page)).toContainText('-$60');

	await add(page, { ...shared, amount: '65.50', description: 'Dashboard glasses' });
	await page.goto('/month?month=2027-12');
	await expect(health).toContainText('$25.50 over');
	expect(await overflow(page)).toBe(0);

	// Tapping the category lists what makes up its amount, for that month only
	await health.click();
	await expect(page).toHaveURL(/\/transactions\?month=2027-12&category=\d+$/);
	await expect(page.getByText('2 transactions')).toBeVisible();
	await expect(row(page, 'Dashboard dentist')).toBeVisible();
	await expect(row(page, 'Dashboard glasses')).toBeVisible();
});

test('today’s transaction shows on This month', async ({ page }) => {
	await signIn(page);
	const freelance = group(page, 'Income').getByRole('link', { name: 'Freelance' });
	await expect(freelance).toContainText('$0 of');
	const nav = page.getByRole('navigation', { name: 'Main' });
	await nav.getByRole('link', { name: 'Add' }).click();
	await field(page, 'Amount').fill('321');
	await field(page, 'Description').fill('Dashboard pay');
	await field(page, 'Category').selectOption({ label: 'Freelance' });
	await field(page, 'Account').selectOption({ label: 'Northbank' });
	await save(page);
	await expect(row(page, 'Dashboard pay')).toBeVisible();
	await nav.getByRole('link', { name: 'Month', exact: true }).click();
	await expect(freelance).toContainText('$321 of');
});

test('Reimbursable counts in the surplus until switched off', async ({ page }) => {
	await signIn(page, drew);
	const shared = { category: 'Reimbursable', account: 'Northbank' };
	await add(page, {
		...shared,
		date: '2035-03-10',
		amount: '100',
		description: 'Surplus work trip'
	});
	await add(page, {
		...shared,
		date: '2035-04-10',
		amount: '130',
		description: 'Surplus repayment',
		moneyBack: true
	});
	await page.goto('/month?month=2035-03');
	await editStart(page).click();
	await field(page, 'Starting balance').fill('1000');
	await save(page);
	await expect(start(page).getByRole('status')).toContainText('Saved');
	const surplus = summary(page).getByText('Surplus', { exact: true }).locator('+ p');
	const count = group(page, 'Other').getByRole('switch', { name: 'Count Reimbursable' });

	await page.goto('/month?month=2035-03');
	await expect(surplus).toHaveText('-$100');
	await expect(runningTotal(page)).toHaveText('$900');
	await expect(summary(page)).toContainText('Reimbursable, paid out $100');
	await page.getByRole('link', { name: 'Next month' }).click();
	await expect(count).toBeChecked();
	await expect(surplus).toHaveText('$130');
	await expect(runningTotal(page)).toHaveText('$1,030');
	await expect(summary(page)).toContainText('Reimbursable, paid back $130');
	await expect(summary(page)).toContainText('Income received $0');
	expect(await overflow(page)).toBe(0);

	const monthly = page
		.getByRole('region', { name: 'Monthly summary' })
		.getByRole('listitem')
		.filter({ hasText: /^\s*April/ });
	await page.goto('/year?year=2035');
	await expect(monthly).toContainText('Surplus $130');
	// It hasn't started, so there is no surplus to date
	await expect(page.getByRole('region', { name: 'Year to date' })).not.toContainText('Surplus');

	await page.goto('/month?month=2035-04');
	const saved = page.waitForResponse((response) => response.request().method() === 'POST');
	await count.uncheck();
	await expect(surplus).toHaveText('$0');
	// March leaves it out too
	await expect(runningTotal(page)).toHaveText('$1,000');
	await expect(summary(page)).not.toContainText('paid back');
	await saved;

	// It is remembered, and the year agrees
	await page.reload();
	await expect(count).not.toBeChecked();
	await expect(surplus).toHaveText('$0');
	await page.goto('/year?year=2035');
	await expect(monthly).toContainText('Surplus $0');
	expect(await overflow(page)).toBe(0);
});

test('Reimbursable can be switched off and on without JavaScript', async ({ browser }) => {
	const page = await browser.newPage({ javaScriptEnabled: false });
	await signIn(page, sam);
	await page.goto('/month?month=2035-06');
	const count = group(page, 'Other').getByRole('switch', { name: 'Count Reimbursable' });
	for (const checked of [false, true]) {
		await count.setChecked(checked);
		await group(page, 'Other').getByRole('button', { name: 'Update surplus' }).click();
		await expect(page.getByRole('heading', { level: 1 })).toHaveText('June 2035');
		await expect(count).toBeChecked({ checked });
	}
	await page.close();
});

test('change month with the arrows and the list', async ({ page }) => {
	await signIn(page);
	const shared = { amount: '15', category: 'Giving', account: 'Northbank' };
	await add(page, { ...shared, date: '2028-01-31', description: 'Month picker gift' });
	const giving = group(page, 'Expenses').getByRole('link', { name: 'Giving' });

	await page.goto('/month?month=2027-12');
	await expect(giving).toContainText('$0 of $100 spent');
	await page.getByRole('link', { name: 'Next month' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('January 2028');
	await expect(page).toHaveTitle('January 2028 · Household Budget');
	await expect(month(page)).toHaveValue('2028-01');
	await expect(giving).toContainText('$15 over');

	await month(page).selectOption({ label: 'February 2028' });
	await expect(page).toHaveURL(/month=2028-02$/);
	await expect(giving).toContainText('$0 of $0 spent');
	await page.getByRole('link', { name: 'Previous month' }).click();
	await expect(giving).toContainText('$15 over');
	await page.goBack();
	await expect(month(page)).toHaveValue('2028-02');

	await page.getByRole('link', { name: 'Month', exact: true }).dblclick();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('This month');

	// A month chosen while the page is still loading is applied once it has
	await delayScripts(page);
	await page.goto('/month?month=2028-02', { waitUntil: 'commit' });
	await month(page).selectOption({ label: 'January 2028' });
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('January 2028');
});

test('Add is in the middle of the bottom bar, and every tab fits', async ({ page }) => {
	await signIn(page);
	const nav = page.getByRole('navigation', { name: 'Main' });
	for (const width of [320, 360, 412, 900]) {
		await page.setViewportSize({ width, height: 800 });
		const box = (await nav.getByRole('link', { name: 'Add' }).boundingBox())!;
		expect(Math.abs(box.x + box.width / 2 - width / 2), `at ${width}`).toBeLessThan(1);
		const tooNarrow = await nav
			.getByRole('link')
			.evaluateAll((links) => links.filter((a) => a.scrollWidth > a.clientWidth).length);
		expect(tooNarrow, `at ${width}`).toBe(0);
		expect(await overflow(page)).toBe(0);
		// Tabs that don't fit would run into each other
		const boxes = await nav.getByRole('link').evaluateAll((links) =>
			links.map((a) => {
				const { left, right } = a.getBoundingClientRect();
				return { left, right };
			})
		);
		boxes.slice(1).forEach((b, i) => expect(b.left).toBeGreaterThanOrEqual(boxes[i].right - 0.5));
	}
});

test('tabs reopen where they were left, and a double tap starts again', async ({ page }) => {
	await signIn(page);
	const nav = page.getByRole('navigation', { name: 'Main' });
	const tab = (name: string) => nav.getByRole('link', { name, exact: true });
	const heading = page.getByRole('heading', { level: 1 });
	// The tabs remember nothing until the page's scripts have started
	const started = () => page.waitForLoadState('networkidle');

	await page.goto('/month?month=2024-11&arrange=1');
	await started();
	await tab('Year').click();
	await expect(page).toHaveURL('/year');
	await page.getByRole('link', { name: 'Previous year' }).click();
	await expect(page).toHaveURL(/year=/);
	const lastYear = page.url();
	await tab('Month').click();
	await expect(heading).toHaveText('November 2024');
	await expect(page).toHaveURL('/month?month=2024-11');
	// One tap on the tab being shown stays there. Any sooner would make it a double tap.
	await page.waitForTimeout(DOUBLE_TAP_MS + 100);
	await tab('Month').click();
	await expect(heading).toHaveText('November 2024');

	// Transactions keep their filters, and reloading forgets nothing
	await group(page, 'Expenses').getByRole('link', { name: 'Giving' }).click();
	await expect(page).toHaveURL(/category=/);
	const filtered = page.url();
	await tab('Year').click();
	await expect(page).toHaveURL(lastYear);
	await page.reload();
	await started();
	await tab('Transactions').click();
	await expect(page).toHaveURL(filtered);

	// It works from another tab as well as from the one being shown
	await tab('Month').dblclick();
	await expect(heading).toHaveText('This month');
	await expect(page).toHaveURL('/month');
	await tab('Transactions').click();
	await expect(page).toHaveURL(filtered);
	await tab('Month').click();
	await expect(heading).toHaveText('This month');

	// Settings returns to the page that was open, and from there its tab leads to the list
	await page.goto('/settings/display');
	await started();
	await tab('Month').click();
	await expect(heading).toHaveText('This month');
	await tab('Settings').click();
	await expect(page).toHaveURL('/settings/display');
	await tab('Settings').click();
	await expect(page).toHaveURL('/settings');

	// Signing out forgets it all
	await page.goto('/month?month=2024-11');
	await page.getByRole('button', { name: 'Sign out' }).click();
	await signIn(page);
	await tab('Transactions').click();
	await expect(page).toHaveURL('/transactions');
	await tab('Month').click();
	await expect(page).toHaveURL('/month');
});

test('savings going out count as spending, and coming back are subtracted', async ({ page }) => {
	await signIn(page);
	const external = 'Northbank Investing: Savings';
	const shared = { category: 'Savings', date: '2028-03-10' };
	const savings = group(page, 'Other').getByRole('link', { name: 'Savings' });

	await add(page, {
		...shared,
		amount: '500',
		description: 'Dashboard savings out',
		from: 'Northbank',
		to: external
	});
	await page.goto('/month?month=2028-03');
	await expect(savings).toContainText('$500 of $0 set aside');
	await expect(summary(page)).toContainText('Total spending $500');

	await add(page, {
		...shared,
		amount: '200',
		description: 'Dashboard savings back',
		from: external,
		to: 'Northbank'
	});
	// Never counted, wherever it is shown
	await add(page, {
		date: '2028-03-11',
		amount: '75',
		description: 'Dashboard card payment',
		category: 'CC payments',
		from: 'Northbank',
		to: 'Skyline'
	});
	await page.goto('/month?month=2028-03');
	await expect(savings).toContainText('$300 of $0 set aside');
	await expect(summary(page)).toContainText('Income received $0');
	await expect(summary(page)).toContainText('Total spending $300');
	await expect(summary(page)).toContainText('-$300');
	// The expenses total explains the part that isn't in its own rows
	await expect(group(page, 'Expenses')).toContainText('Expenses above $0 of $0');
	await expect(group(page, 'Expenses')).toContainText('Set aside, under Other $300 of $0');
	await expect(group(page, 'Other').getByRole('link', { name: 'CC payments' })).toContainText(
		'$75'
	);
});

test('the running total starts from a balance that can be entered for any month', async ({
	page
}) => {
	await signIn(page);
	await add(page, {
		date: '2029-01-10',
		amount: '40',
		description: 'Balance groceries',
		category: 'Grocery',
		account: 'Maple'
	});
	await add(page, {
		date: '2029-01-20',
		amount: '100',
		description: 'Balance card payment',
		category: 'CC payments',
		from: 'Northbank',
		to: 'Maple'
	});

	await page.goto('/month?month=2029-01');
	const northbank = account(page, 'Northbank');
	const maple = account(page, 'Maple');
	await expect(panel(page).getByRole('heading', { level: 3 })).toHaveText([
		'Northbank',
		'Bluebird',
		'Maple',
		'Skyline',
		'Cashback',
		'Voyager'
	]);
	await expect(maple).toContainText('Money in $100');
	await expect(maple).toContainText('Money out $40');
	await expect(northbank).toContainText('Money out $100');
	await expect(panel(page)).not.toContainText(/balance|ending/i);
	await expect(panel(page).getByRole('link')).toHaveCount(0);

	await expect(runningTotal(page)).toHaveText('Not set');
	await expect(start(page)).toContainText('Starting balance Not set');
	// An amount is typed as it is, never with a minus sign
	await editStart(page).click();
	await field(page, 'Starting balance').fill('-500');
	expect(await overflow(page)).toBe(0);
	await save(page);
	await expect(page.getByText('without a minus sign')).toBeVisible();
	await expect(field(page, 'Starting balance')).toBeFocused();
	await expect(field(page, 'Starting balance')).toHaveValue('-500');
	await field(page, 'Starting balance').fill('1,000');
	await save(page);
	await expect(start(page).getByRole('status')).toHaveText(
		'Saved the January 2029 starting balance: $1,000.'
	);
	await expect(field(page, 'Starting balance')).toBeHidden();
	await expect(start(page)).toContainText('Starting balance $1,000');
	// There is nothing before it to differ from
	await expect(start(page).locator('details')).toHaveCount(0);
	// The $40 spent on a card counts, and the $100 card payment doesn't
	await expect(runningTotal(page)).toHaveText('$960');

	// The next month starts where this one ends, until something else is entered
	await page.getByRole('link', { name: 'Next month' }).click();
	await expect(start(page)).toContainText(
		"Starting balance $960 Where it came from The previous month's running total"
	);
	await expect(runningTotal(page)).toHaveText('$960');
	await expect(start(page).getByRole('status')).toBeHidden();
	await editStart(page).click();
	await field(page, 'Starting balance').fill('950');
	await save(page);
	// The difference is behind a warning sign
	const difference = start(page).getByText(
		"Entered. $10 less than the previous month's running total ($960)"
	);
	await expect(difference).toBeHidden();
	await start(page).locator('summary').click();
	await expect(difference).toBeVisible();
	await expect(runningTotal(page)).toHaveText('$950');

	await editStart(page).click();
	await expect(field(page, 'Starting balance')).toHaveValue('950.00');
	await page.getByRole('switch', { name: 'Below zero' }).check();
	await field(page, 'Amount below zero').fill('25');
	await save(page);
	await expect(runningTotal(page)).toHaveText('-$25');
	await page.setViewportSize({ width: 320, height: 640 });
	expect(await overflow(page)).toBe(0);

	await editStart(page).click();
	await expect(page.getByRole('switch', { name: 'Below zero' })).toBeChecked();
	await page.getByRole('button', { name: 'Remove' }).click();
	await expect(start(page).getByRole('status')).toHaveText(
		'Removed the February 2029 starting balance: -$25.'
	);
	await expect(runningTotal(page)).toHaveText('$960');
});

test('transfers with external accounts change the running total, and not the surplus', async ({
	page
}) => {
	await signIn(page);
	const shared = { category: 'Transfers', date: '2036-05-10' };
	const external = 'Harbor HSA';
	await add(page, {
		...shared,
		amount: '500',
		description: 'Running total out',
		from: 'Northbank',
		to: external
	});
	await page.goto('/month?month=2036-05&start=1');
	await field(page, 'Starting balance').fill('2000');
	await save(page);
	await expect(start(page).getByRole('status')).toContainText('Saved');
	await expect(runningTotal(page)).toHaveText('$1,500');
	await expect(start(page)).toContainText('Transferred to external accounts -$500');
	await expect(summary(page).getByText('Surplus', { exact: true }).locator('+ p')).toHaveText('$0');

	await add(page, {
		...shared,
		amount: '700',
		description: 'Running total in',
		from: external,
		to: 'Northbank'
	});
	await page.setViewportSize({ width: 320, height: 640 });
	await page.goto('/month?month=2036-05');
	await expect(runningTotal(page)).toHaveText('$2,200');
	await expect(start(page)).toContainText('Transferred from external accounts $200');
	expect(await overflow(page)).toBe(0);
	await page.getByRole('link', { name: 'Next month' }).click();
	await expect(start(page)).toContainText('Starting balance $2,200');
	await expect(start(page)).not.toContainText('Transferred');
	await expect(runningTotal(page)).toHaveText('$2,200');
});

test('a lost connection keeps a typed balance', async ({ page }) => {
	await signIn(page);
	await page.goto('/month?month=2043-01');
	await editStart(page).click();
	await field(page, 'Starting balance').fill('77');
	const home = (url: URL) => url.pathname === '/month';
	await page.route(home, (route) =>
		route.request().method() === 'POST' ? route.abort() : route.continue()
	);
	await save(page);
	await expect(page.getByRole('alert')).toContainText('may not have been saved');
	await expect(field(page, 'Starting balance')).toHaveValue('77');
	await page.unroute(home);
	await save(page);
	await expect(start(page)).toContainText(/Starting balance.*\$77/s);
	// Saving must not lose your place
	await expect(start(page).getByRole('status')).toBeInViewport();
	await expect(editStart(page)).toBeFocused();
});

test('the dashboard and the starting balance work without JavaScript', async ({ browser }) => {
	const page = await browser.newPage({ javaScriptEnabled: false });
	await signIn(page);
	await page.goto('/month?month=2029-01');
	await month(page).selectOption({ label: 'February 2029' });
	await page.getByRole('button', { name: 'Go' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('February 2029');

	await page.goto('/month?month=2044-01');
	await editStart(page).click();
	await field(page, 'Starting balance').fill('lots');
	await save(page);
	await expect(page.getByText('Enter an amount such as')).toBeVisible();
	await expect(field(page, 'Starting balance')).toHaveValue('lots');
	await field(page, 'Starting balance').fill('12.34');
	await save(page);
	await expect(start(page)).toContainText(/Starting balance.*\$12\.34/s);
	await expect(start(page).getByRole('status')).toBeInViewport();
	await page.close();
});

test('every section starts open and can be closed', async ({ page }) => {
	await signIn(page);
	// Until the page's scripts have started, tapping a card does nothing
	await page.waitForLoadState('networkidle');
	for (const name of ['Overview', 'Expenses', 'Income', 'Other', 'Accounts']) {
		const contents =
			name === 'Overview'
				? page.getByText('Income received')
				: group(page, name).getByRole('listitem').first();
		await expect(contents).toBeVisible();
		await group(page, name).getByRole('heading', { level: 2 }).click();
		await expect(contents).toBeHidden();
	}
	// They stay closed when the month changes
	await page.getByRole('link', { name: 'Next month' }).click();
	await expect(page.getByRole('heading', { level: 1 })).not.toHaveText('This month');
	await expect(group(page, 'Expenses').getByRole('listitem').first()).toBeHidden();
});

/** Drags a category by its handle until it covers another one, as a finger or mouse would. */
async function dragOnto(page: Page, name: string, target: string) {
	const from = (await page.getByRole('button', { name: `Move ${name}` }).boundingBox())!;
	const to = (await page.getByRole('button', { name: `Move ${target}` }).boundingBox())!;
	const x = from.x + from.width / 2;
	await page.mouse.move(x, from.y + from.height / 2);
	await page.mouse.down();
	await page.mouse.move(x, to.y + to.height / 2, { steps: 8 });
	await page.mouse.up();
}

test('categories are dragged into an order that only that person sees', async ({
	page,
	browser
}) => {
	await signIn(page);
	const names = group(page, 'Income').getByRole('listitem');
	// A card that was closed stays closed after rearranging
	await group(page, 'Income').getByRole('heading', { level: 2 }).click();
	await expect(names.first()).toBeHidden();
	await rearrange(page);
	await group(page, 'Income').getByRole('button', { name: 'Income', exact: true }).click();
	await expect(names).toHaveText(['Salary', 'Freelance', 'Misc']);
	expect(await overflow(page)).toBe(0);

	await page.getByRole('button', { name: 'Move Salary' }).scrollIntoViewIfNeeded();
	await dragOnto(page, 'Misc', 'Salary');
	await expect(names).toHaveText(['Misc', 'Salary', 'Freelance']);
	await dragOnto(page, 'Misc', 'Salary');
	await expect(names).toHaveText(['Salary', 'Misc', 'Freelance']);

	const saved = page.waitForResponse((response) => response.request().method() === 'POST');
	await page.getByRole('button', { name: 'Move Freelance' }).press('ArrowUp');
	await expect(names).toHaveText(['Salary', 'Freelance', 'Misc']);
	await expect(page.getByRole('button', { name: 'Move Freelance' })).toBeFocused();
	await saved;
	const savedAgain = page.waitForResponse((response) => response.request().method() === 'POST');
	await page.getByRole('button', { name: 'Move Freelance' }).press('ArrowUp');
	await savedAgain;
	await page.getByRole('link', { name: 'Done' }).click();
	await expect(names.first()).toBeHidden();
	await page.reload();
	await expect(names).toHaveText([/^\s*Freelance/, /^\s*Salary/, /^\s*Misc/]);

	// Forms use the same order
	await page.goto('/transactions/new');
	const options = (on: Page) => field(on, 'Category').locator('optgroup[label="Income"] option');
	await expect(options(page)).toHaveText(['Freelance', 'Salary', 'Misc']);

	const other = await browser.newPage();
	await signIn(other, sam);
	await other.goto('/transactions/new');
	await expect(options(other)).toHaveText(['Salary', 'Freelance', 'Misc']);
	await other.close();
});

test('cards are dragged into an order that only that person sees', async ({ page, browser }) => {
	await signIn(page);
	const titles = (on: Page) => on.getByRole('heading', { level: 2 });
	const usual = ['Overview', 'Expenses', 'Income', 'Other', 'Accounts'];
	await expect(titles(page)).toHaveText(usual);
	await rearrange(page);
	const saved = page.waitForResponse((response) => response.request().method() === 'POST');
	await dragOnto(page, 'Accounts card', 'Expenses card');
	await saved;
	const chosen = ['Overview', 'Accounts', 'Expenses', 'Income', 'Other'];
	await expect(titles(page)).toHaveText(chosen);
	await page.getByRole('link', { name: 'Done' }).click();
	await expect(page.getByRole('link', { name: 'Rearrange' })).toBeVisible();
	await expect(titles(page)).toHaveText(chosen);
	await page.reload();
	await expect(titles(page)).toHaveText(chosen);

	const other = await browser.newPage();
	await signIn(other, sam);
	await expect(titles(other)).toHaveText(usual);
	await other.close();
});

test('the pie and each category show their share', async ({ page }) => {
	await signIn(page);
	const shared = { account: 'Northbank', date: '2028-05-05' };
	await page.goto('/month?month=2028-05');
	const pie = page.getByRole('list', { name: 'Where the spending went' });
	const grocery = group(page, 'Expenses').getByRole('link', { name: 'Grocery' });
	await expect(grocery).not.toContainText('of income');
	await expect(pie).toBeHidden();

	await add(page, { ...shared, amount: '1000', description: 'Share pay', category: 'Salary' });
	await add(page, { ...shared, amount: '300', description: 'Share food', category: 'Grocery' });
	await add(page, { ...shared, amount: '100', description: 'Share trip', category: 'Travel' });
	await page.goto('/month?month=2028-05');
	await expect(grocery).toContainText('30% of income');
	await expect(group(page, 'Income').getByRole('link', { name: 'Salary' })).toContainText(
		'100% of income'
	);
	await expect(pie.getByRole('listitem')).toHaveText([
		/Grocery\s+\$300\s+75%/,
		/Travel\s+\$100\s+25%/
	]);
	// The slices, and not the pen beside the starting balance
	await expect(summary(page).locator('path:not(a path)')).toHaveCount(2);
	expect(await overflow(page)).toBe(0);
	await pie.getByRole('link', { name: 'Travel' }).click();
	await expect(row(page, 'Share trip')).toBeVisible();
});

test('dragging works by touch, and scrolls the page near its edge', async ({ page }) => {
	await signIn(page, sam);
	await rearrange(page);
	await group(page, 'Expenses').getByRole('button', { name: 'Expenses', exact: true }).click();
	const names = group(page, 'Expenses').getByRole('listitem');
	await expect(names.first()).toHaveText('Rent & Utilities');
	const box = (await page.getByRole('button', { name: 'Move Rent & Utilities' }).boundingBox())!;
	const x = box.x + box.width / 2;
	const y = box.y + box.height / 2;

	const client = await page.context().newCDPSession(page);
	const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchY?: number) =>
		client.send('Input.dispatchTouchEvent', {
			type,
			touchPoints: touchY === undefined ? [] : [{ x, y: touchY }]
		});
	const bottom = page.viewportSize()!.height - 80;
	await touch('touchStart', y);
	for (let i = 1; i <= 10; i++) await touch('touchMove', y + ((bottom - y) * i) / 10);
	// Holding it there scrolls until the last row is reached
	await expect(page.getByRole('button', { name: 'Move Spending' })).toBeInViewport();
	await expect
		.poll(() =>
			names.evaluateAll((rows) => {
				const [first, last] = [rows[0], rows.at(-1)!].map((r) => r.getBoundingClientRect().top);
				return first > last;
			})
		)
		.toBe(true);
	const saved = page.waitForResponse((response) => response.request().method() === 'POST');
	await touch('touchEnd');
	await saved;
	await expect(names.last()).toHaveText('Rent & Utilities');
	await page.getByRole('link', { name: 'Done' }).click();
	await expect(names.last()).toContainText('Rent & Utilities');
});

test('a lost connection says the order may not be saved, and the next move saves it', async ({
	page
}) => {
	await signIn(page, sam);
	await page.goto('/month?arrange=1');
	const open = group(page, 'Other').getByRole('button', { name: 'Other', exact: true });
	await open.click();
	const names = group(page, 'Other').getByRole('listitem');
	const handle = page.getByRole('button', { name: 'Move Reimbursable' });
	const home = (url: URL) => url.pathname === '/month';
	await page.route(home, (route) =>
		route.request().method() === 'POST' ? route.abort() : route.continue()
	);
	await handle.press('ArrowUp');
	await expect(page.getByRole('alert')).toContainText('may not have been saved');
	await page.unroute(home);
	await handle.press('ArrowUp');
	await expect(page.getByRole('alert')).toBeHidden();
	await page.reload();
	await open.click();
	await expect(names).toHaveText([
		'Savings',
		'Investments',
		'Reimbursable',
		'Transfers',
		'CC payments'
	]);
});
