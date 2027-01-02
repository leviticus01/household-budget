import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { actAsIPhoneApp, add, delayScripts, field, overflow, rearrange, save } from './helpers.ts';
import { alex, jo, kim, lee, pat, robin, signIn, submitLogin } from './users.ts';

// These run after the other tests, but beside each other. Each one uses its own accounts,
// categories and years, and leaves the seeded ones alone.

const group = (page: Page, name: string) => page.getByRole('region', { name, exact: true });
const status = (page: Page) => page.getByRole('status');
/** The switches for one page's cards. Some cards have the same name on both pages. */
const startsOpen = (page: Page, which: 'month' | 'year') =>
	page.getByRole('group', { name: `Cards that start open on the ${which} page` });
const rowLink = (page: Page, name: string) =>
	page.getByRole('link', { name: new RegExp(`^${name}`) });

/** Presses a button on the page, then the same one in the confirmation. */
async function confirm(page: Page, verb: string) {
	await page.getByRole('button', { name: verb, exact: true }).click();
	await page.getByRole('dialog').getByRole('button', { name: verb, exact: true }).click();
}

async function addAccount(page: Page, name: string, type: string) {
	await page.goto('/menu/accounts');
	await page.getByRole('link', { name: 'Add an account' }).click();
	await field(page, 'Name').fill(name);
	await field(page, 'Type').selectOption({ label: type });
	await save(page);
	await expect(status(page)).toHaveText(`Added ${name}.`);
}

async function addCategory(page: Page, name: string, type = 'Expense') {
	await page.goto('/menu/categories');
	await page.getByRole('link', { name: 'Add a category' }).click();
	await field(page, 'Name').fill(name);
	await field(page, 'Type').selectOption({ label: type });
	await save(page);
	await expect(status(page)).toHaveText(`Added ${name}.`);
}

const yearForm = (page: Page, name: string) =>
	page.getByRole('form', { name: `Budget for ${name}`, exact: true });
const monthForm = (page: Page, name: string) =>
	page.getByRole('form', { name: `Budget for one month of ${name}`, exact: true });

test('Menu opens from the bottom bar, and every page fits a narrow phone', async ({ page }) => {
	await page.setViewportSize({ width: 320, height: 640 });
	await signIn(page);
	const tab = page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Menu' });
	await tab.click();
	await expect(page).toHaveTitle('Menu · Household Budget');
	const { version } = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string };
	await expect(page.getByText(`Version ${version}`, { exact: true })).toBeVisible();
	await expect(tab).toHaveAttribute('aria-current', 'page');
	expect(await overflow(page)).toBe(0);
	for (const [name, items] of [
		['Budget', ['Audits', 'Expected Transactions']],
		['Manage', ['Accounts', 'Categories', 'Plan Budget Amounts']],
		['Settings', ['Display', 'User', 'Export database']],
		['About', ["What's new", 'User guide']]
	] as const) {
		await expect(group(page, name).getByRole('link')).toHaveText(
			items.map((item) => new RegExp(`^\\s*${item}`))
		);
	}
	await expect(rowLink(page, 'User guide')).toHaveAttribute(
		'href',
		`https://github.com/leviticus01/household-budget/blob/v${version}/docs/using.md`
	);
	for (const [link, title] of [
		['Categories', 'Categories'],
		['Accounts', 'Accounts'],
		['Plan Budget Amounts', 'Plan Budget Amounts'],
		['Expected Transactions', 'Expected Transactions'],
		['Audits', 'Audits'],
		['Display', 'Display'],
		['User', 'User'],
		['Export database', 'Export database'],
		["What's new", "What's new"]
	] as const) {
		// The first, because "User guide" also starts with "User"
		await rowLink(page, link).first().click();
		await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
		await expect(tab).toHaveAttribute('aria-current', 'true');
		expect(await overflow(page), link).toBe(0);
		await page.getByRole('main').getByRole('link', { name: 'Menu', exact: true }).click();
		await expect(page.getByRole('heading', { level: 1 })).toHaveText('Menu');
	}
});

test('menu pages need sign-in', async ({ page }) => {
	for (const path of [
		'',
		'/accounts',
		'/categories',
		'/budgets',
		'/audits',
		'/audits/new',
		'/display',
		'/expected',
		'/user',
		'/export',
		'/whats-new'
	]) {
		await page.goto(`/menu${path}`);
		await expect(page).toHaveURL('/login');
	}
});

test('a card is added, changed, archived and restored', async ({ page }) => {
	await signIn(page);
	await addAccount(page, 'Test Card', 'Credit card');
	await expect(group(page, 'Your accounts')).toContainText('Test Card');

	await rowLink(page, 'Test Card').click();
	await field(page, 'Name').fill('Test Card X');
	await field(page, 'Provider (optional)').fill('Union');
	await save(page);
	await expect(rowLink(page, 'Test Card X')).toContainText('Credit card · Union');

	// Used once, it can't be deleted or change type
	await add(page, {
		date: '2024-01-05',
		amount: '40',
		description: 'Settings card test',
		category: 'Grocery',
		account: 'Test Card X'
	});
	await page.goto('/month?month=2024-01');
	const card = group(page, 'Accounts').getByRole('listitem').filter({ hasText: 'Test Card X' });
	await expect(card).toContainText('Money out $40');
	await expect(card).not.toContainText('balance');

	await page.goto('/menu/accounts');
	await rowLink(page, 'Test Card X').click();
	await expect(field(page, 'Type').locator('option')).toHaveText(['Credit card']);
	await expect(page.getByRole('button', { name: 'Delete' })).toBeHidden();
	await page.getByRole('button', { name: 'Archive' }).click();
	const dialog = page.getByRole('dialog');
	await expect(dialog).toContainText('Its history is kept');
	await expect(dialog).not.toContainText('balance');
	await dialog.getByRole('button', { name: 'Archive' }).click();
	await expect(status(page)).toHaveText('Archived Test Card X.');
	await expect(group(page, 'Archived')).toContainText('Test Card X');

	const option = field(page, 'Account').locator('option', { hasText: 'Test Card X' });
	await page.goto('/transactions/new');
	await expect(option).toHaveCount(0);

	await page.goto('/menu/accounts');
	await rowLink(page, 'Test Card X').click();
	await confirm(page, 'Restore');
	await expect(group(page, 'Your accounts')).toContainText('Test Card X');
	await page.goto('/transactions/new');
	await expect(option).toHaveCount(1);
});

test('an unused external account can be deleted', async ({ page }) => {
	await signIn(page);
	await addAccount(page, 'Test Brokerage', 'External');
	await expect(group(page, 'External accounts')).toContainText('Test Brokerage');
	await rowLink(page, 'Test Brokerage').click();
	await confirm(page, 'Delete');
	await expect(status(page)).toHaveText('Deleted Test Brokerage.');
	await expect(rowLink(page, 'Test Brokerage')).toBeHidden();
});

test('a category is added, refused a taken name, and locked once used', async ({ page }) => {
	await signIn(page);
	await addCategory(page, 'Test Pets');

	await page.getByRole('link', { name: 'Add a category' }).click();
	await field(page, 'Name').fill('test pets');
	await field(page, 'Type').selectOption({ label: 'Expense' });
	await save(page);
	await expect(page.getByText('There is already a category of this type called')).toBeVisible();
	await expect(field(page, 'Name')).toBeFocused();
	await expect(field(page, 'Name')).toHaveValue('test pets');
	await page.getByRole('link', { name: 'Cancel' }).click();

	// Free to change until it is used
	await rowLink(page, 'Test Pets').click();
	await field(page, 'Name').fill('Test Vet');
	await page.getByRole('switch', { name: 'Counts toward totals' }).uncheck();
	await save(page);
	await expect(group(page, 'Other')).toContainText('Test Vet Expense · not counted');

	await add(page, {
		date: '2030-02-05',
		amount: '12',
		description: 'Settings vet test',
		category: 'Test Vet',
		account: 'Northbank'
	});
	await page.goto('/menu/categories');
	await rowLink(page, 'Test Vet').click();
	await expect(page.getByText("This can't change, because it is in use.")).toBeVisible();
	await expect(field(page, 'Type')).toBeHidden();
	await expect(page.getByRole('button', { name: 'Delete' })).toBeHidden();

	await confirm(page, 'Archive');
	await expect(group(page, 'Archived')).toContainText('Test Vet');
	// Its month still shows it, and other months don't
	await page.goto('/month?month=2030-02');
	await expect(group(page, 'Other')).toContainText('Test Vet (archived)');
	await page.goto('/month?month=2030-03');
	await expect(group(page, 'Other')).not.toContainText('Test Vet');
});

test('an unused category can be deleted', async ({ page }) => {
	await signIn(page);
	await addCategory(page, 'Test Mistake', 'Income');
	await rowLink(page, 'Test Mistake').click();
	await confirm(page, 'Delete');
	await expect(status(page)).toHaveText('Deleted Test Mistake.');
	await expect(rowLink(page, 'Test Mistake')).toBeHidden();
});

test('budget changes show on the month page', async ({ page }) => {
	await signIn(page);
	await addCategory(page, 'Test Garden');
	const budget = group(page, 'Expenses').getByRole('link', { name: 'Test Garden' });
	const planned = async (month: string, amount: string) => {
		await page.goto(`/month?month=${month}`);
		await expect(budget).toContainText(`$0 of ${amount} spent`);
	};

	await page.goto('/menu/budgets?year=2031');
	await expect(rowLink(page, 'Test Garden')).toContainText('No budget');
	await rowLink(page, 'Test Garden').click();
	await yearForm(page, 'Test Garden').getByLabel('Amount').fill('100');
	await save(page);
	await expect(status(page)).toHaveText('Saved Test Garden: $100, for all of 2031.');
	await expect(status(page)).toBeInViewport();
	await planned('2031-01', '$100');

	// One month of its own
	await page.goto('/menu/budgets?year=2031');
	await rowLink(page, 'Test Garden').click();
	await monthForm(page, 'Test Garden').getByLabel('Amount').fill('300');
	await monthForm(page, 'Test Garden').getByLabel('Month').selectOption({ label: 'August' });
	await page.getByRole('button', { name: 'Set this month' }).click();
	await expect(status(page)).toHaveText('Saved Test Garden: $300, for August 2031 only.');

	// From a month on, which leaves the ones before it, and August, alone
	await yearForm(page, 'Test Garden').getByLabel('Amount').fill('150');
	await yearForm(page, 'Test Garden').getByLabel('Applies to').selectOption({ label: 'June on' });
	await save(page);
	await expect(status(page)).toHaveText(
		'Saved Test Garden: $150, for June 2031 on. August still has its own.'
	);
	await expect(rowLink(page, 'Test Garden')).toContainText('$150 / mo');
	await expect(rowLink(page, 'Test Garden')).toContainText('Except Jan–May $100, Aug $300');
	await planned('2031-05', '$100');
	await planned('2031-06', '$150');
	await planned('2031-08', '$300');

	await page.goto('/menu/budgets?year=2031');
	await rowLink(page, 'Test Garden').click();
	await page.getByRole('button', { name: "Remove August's own budget" }).click();
	await expect(status(page)).toHaveText("Removed Test Garden's own budget for August 2031: $300.");
	// Following a link, as a phone would, never shows the old figure
	await page.getByRole('link', { name: 'Month', exact: true }).click();
	await planned('2031-08', '$150');
});

test('budget totals follow each change, by month and by year', async ({ page }) => {
	await signIn(page);
	await page.setViewportSize({ width: 320, height: 640 });
	const total = (name: string) => group(page, 'Totals').getByRole('row', { name });
	const budget = async (name: string, size: string, isPercent = false) => {
		await page.goto('/menu/budgets?year=2044');
		await rowLink(page, name).click();
		const form = yearForm(page, name);
		if (isPercent) {
			await form.getByLabel('Budget as').selectOption({ label: 'A percent of income' });
		}
		await form.getByLabel(isPercent ? 'Percent' : 'Amount').fill(size);
		await save(page);
		await expect(status(page)).toContainText(`Saved ${name}`);
	};
	await page.goto('/menu/budgets?year=2044');
	await expect(total('Expenses')).toHaveText(/Expenses\s*\$0\s*\$0/);

	await budget('Salary', '15000');
	await budget('Travel', '400');
	await budget('Charity', '10', true);
	await budget('Savings', '50.50');
	await expect(total('Income')).toHaveText(/Income\s*\$15,000\s*\$180,000/);
	await expect(total('Expenses')).toHaveText(/Expenses\s*\$1,900\s*\$22,800/);
	await expect(total('Set aside')).toHaveText(/Set aside\s*\$50\.50\s*\$606/);
	await expect(total('Left over')).toHaveText(/Left over\s*\$13,049\.50\s*\$156,594/);
	await expect(group(page, 'Totals')).toContainText('Percentages are of planned income.');

	// The page updates without being reloaded
	await rowLink(page, 'Travel').click();
	await monthForm(page, 'Travel').getByLabel('Amount').fill('500');
	await page.getByRole('button', { name: 'Set this month' }).click();
	await expect(total('Expenses')).toHaveText(/Expenses\s*\$1,900\s*\$22,900/);
	await expect(total('Left over')).toHaveText(/Left over\s*\$13,049\.50\s*\$156,494/);
	expect(await overflow(page)).toBe(0);
});

test('a percent budget keeps earlier months following income', async ({ page }) => {
	await signIn(page);
	await addCategory(page, 'Test Pledge');
	const pay = { category: 'Salary', account: 'Northbank', amount: '1000' };
	// Past months follow the income received
	await add(page, { ...pay, date: '2022-01-05', description: 'Settings pay January' });
	await add(page, { ...pay, date: '2022-02-05', description: 'Settings pay February' });

	const form = yearForm(page, 'Test Pledge');
	await page.goto('/menu/budgets?year=2022');
	await rowLink(page, 'Test Pledge').click();
	await form.getByLabel('Budget as').selectOption({ label: 'A percent of income' });
	await form.getByLabel('Percent').fill('110');
	await save(page);
	await expect(page.getByText('Enter a percentage from 0 to 100')).toBeVisible();
	await form.getByLabel('Percent').fill('10');
	await save(page);
	await expect(status(page)).toContainText('10% of income, for all of 2022');

	await rowLink(page, 'Test Pledge').click();
	await form.getByLabel('Percent').fill('12.5');
	await form.getByLabel('Applies to').selectOption({ label: 'February on' });
	await save(page);
	await expect(rowLink(page, 'Test Pledge')).toContainText('Except Jan 10% of income');

	const pledge = group(page, 'Expenses').getByRole('link', { name: 'Test Pledge' });
	await page.goto('/month?month=2022-02');
	await expect(pledge).toContainText('$0 of $125 spent');
	await add(page, { ...pay, date: '2022-01-20', description: 'Settings pay corrected' });
	await page.goto('/month?month=2022-01');
	await expect(pledge).toContainText('$0 of $200 spent');
	await expect(pledge).toContainText('Budget is 10% of income');
});

test('income offers no percentage', async ({ page }) => {
	await signIn(page);
	await page.goto('/menu/budgets?year=2036');
	await rowLink(page, 'Salary').click();
	await expect(yearForm(page, 'Salary').getByLabel('Amount')).toBeVisible();
	await expect(page.getByLabel('Budget as')).toHaveCount(0);
});

test('last year’s budgets are copied without replacing any', async ({ page }) => {
	await signIn(page);
	for (const name of ['Test Copy A', 'Test Copy B']) {
		await addCategory(page, name);
		await page.goto('/menu/budgets?year=2033');
		await rowLink(page, name).click();
		await yearForm(page, name).getByLabel('Amount').fill('70');
		await save(page);
		await expect(status(page)).toContainText(`Saved ${name}`);
	}
	await page.getByRole('link', { name: 'Next year, 2034' }).click();
	await rowLink(page, 'Test Copy B').click();
	await yearForm(page, 'Test Copy B').getByLabel('Amount').fill('90');
	await save(page);
	await expect(rowLink(page, 'Test Copy B')).toContainText('$90 / mo');

	await page.getByRole('button', { name: 'Copy 2033 budgets' }).click();
	await expect(status(page)).toHaveText('Copied 1 budget from 2033.');
	await expect(rowLink(page, 'Test Copy A')).toContainText('$70 / mo');
	await expect(rowLink(page, 'Test Copy B')).toContainText('$90 / mo');
	await expect(page.getByRole('button', { name: 'Copy 2033 budgets' })).toBeHidden();
	await page.goto('/month?month=2034-01');
	await expect(group(page, 'Expenses').getByRole('link', { name: 'Test Copy A' })).toContainText(
		'$0 of $70 spent'
	);
});

test('cards start as that person chose, whatever their order', async ({ page, browser }) => {
	await signIn(page, kim);
	const income = (on: Page) => group(on, 'Income').getByRole('listitem').first();
	await expect(income(page)).toBeVisible();
	await page.goto('/menu/display');
	await startsOpen(page, 'month').getByRole('switch', { name: 'Income' }).uncheck();
	await save(page);
	await expect(status(page)).toContainText('Saved.');
	await page.getByRole('link', { name: 'Month', exact: true }).click();
	await expect(group(page, 'Expenses').getByRole('listitem').first()).toBeVisible();
	await expect(income(page)).toBeHidden();

	// Rearranging the cards keeps the choice
	await rearrange(page);
	const saved = page.waitForResponse((response) => response.request().method() === 'POST');
	await page.getByRole('button', { name: 'Move Income card' }).press('ArrowUp');
	await saved;
	await page.goto('/');
	await expect(page.getByRole('heading', { level: 2 })).toHaveText([
		'Overview',
		'Income',
		'Expenses',
		'Other',
		'Accounts'
	]);
	await expect(income(page)).toBeHidden();

	const other = await browser.newPage();
	await signIn(other, alex);
	await expect(income(other)).toBeVisible();
	await other.close();
});

test('the year’s cards start as that person chose, whatever their order', async ({
	page,
	browser
}) => {
	await signIn(page, robin);
	const table = (on: Page) => group(on, 'Monthly summary').getByRole('listitem').first();
	const income = (on: Page) => group(on, 'Income').getByRole('listitem').first();
	await page.goto('/year?year=2042');
	await expect(table(page)).toBeVisible();
	await page.goto('/menu/display');
	const choices = startsOpen(page, 'year').getByRole('switch');
	await expect(choices).toHaveCount(6);
	// The month page has an Income card too
	await startsOpen(page, 'year').getByRole('switch', { name: 'Income', exact: true }).uncheck();
	await startsOpen(page, 'year').getByRole('switch', { name: 'Monthly summary' }).uncheck();
	// Another test switches it off for this person, and Rearrange needs it
	await page.getByRole('switch', { name: 'Rearrange button' }).check();
	expect(await overflow(page)).toBe(0);
	await save(page);
	await expect(status(page)).toHaveText('Saved.');
	await page.goto('/month');
	await expect(income(page)).toBeVisible();

	await page.goto('/year?year=2042');
	await expect(group(page, 'Expenses').getByRole('listitem').first()).toBeVisible();
	await expect(income(page)).toBeHidden();
	await expect(table(page)).toBeHidden();

	// Rearranging the cards keeps the choice
	await rearrange(page);
	const saved = page.waitForResponse((response) => response.request().method() === 'POST');
	await page.getByRole('button', { name: 'Move Monthly summary card' }).press('ArrowUp');
	await saved;
	await page.goto('/year?year=2042');
	await expect(page.getByRole('heading', { level: 2 }).nth(4)).toHaveText('Monthly summary');
	await expect(table(page)).toBeHidden();
	await expect(income(page)).toBeHidden();
	await page.goto('/menu/display');
	await expect(startsOpen(page, 'year').getByRole('switch', { checked: false })).toHaveCount(2);

	const other = await browser.newPage();
	await signIn(other, alex);
	await other.goto('/year?year=2042');
	await expect(table(other)).toBeVisible();
	await other.close();
});

test('expenses show what is left, spent or used on the month and year', async ({ page }) => {
	await signIn(page, jo);
	// Its own year, with a budget of $100 a month
	await page.goto('/menu/budgets?year=2021');
	await rowLink(page, 'Travel').click();
	await yearForm(page, 'Travel').getByLabel('Amount').fill('100');
	await save(page);
	await expect(status(page)).toContainText('Saved Travel');
	await add(page, {
		date: '2021-01-05',
		amount: '125',
		description: 'Settings figure trip',
		category: 'Travel',
		account: 'Northbank'
	});
	const onMonth = group(page, 'Expenses').getByRole('link', { name: 'Travel' });
	const onYear = group(page, 'Expenses').getByRole('listitem').filter({ hasText: 'Travel' });
	const choose = async (label: string) => {
		await page.goto('/menu/display');
		await field(page, 'Show expenses as').selectOption({ label });
		await save(page);
		await expect(status(page)).toHaveText('Saved.');
	};

	for (const [label, month, year] of [
		[
			'$ left',
			/\$25 over\s+\$125 of \$100 spent/,
			/\$1,075 left\s+\$125 of \$1,200 spent\s*10% used/
		],
		[
			'$ spent',
			/\$125 spent\s+\$25 over, \$100 budget/,
			/\$125 spent\s+\$1,075 left, \$1,200 budget\s*10% used/
		],
		['% used', /125% used\s+\$125 of \$100 spent/, /10% used\s+\$125 of \$1,200 spent/]
	] as const) {
		if (label !== '$ left') await choose(label);
		await page.setViewportSize({ width: 320, height: 640 });
		await page.goto('/month?month=2021-01');
		await expect(onMonth).toHaveText(month);
		expect(await overflow(page)).toBe(0);
		await page.goto('/year?year=2021');
		await expect(onYear).toContainText(year);
		expect(await overflow(page)).toBe(0);
	}
	await page.goto('/menu/display');
	await expect(field(page, 'Show expenses as').locator('option:checked')).toHaveText('% used');
});

test('theme, home screen and what shows are each person’s own', async ({ page, browser }) => {
	const background = (on: Page) =>
		on.evaluate(() => getComputedStyle(document.querySelector('header')!).backgroundColor);
	await page.emulateMedia({ colorScheme: 'light' });
	await signIn(page, lee);
	const light = await background(page);

	await add(page, {
		date: '2032-01-05',
		amount: '1000',
		description: 'Settings stats pay',
		category: 'Salary',
		account: 'Northbank'
	});
	await add(page, {
		date: '2032-01-06',
		amount: '100',
		description: 'Settings stats food',
		category: 'Grocery',
		account: 'Northbank'
	});
	const pie = (on: Page) => on.getByRole('heading', { name: 'Where the spending went' });
	const grocery = (on: Page) => group(on, 'Expenses').getByRole('link', { name: 'Grocery' });
	await page.goto('/month?month=2032-01');
	await expect(pie(page)).toBeVisible();
	await expect(grocery(page)).toContainText('10% of income');

	await add(page, {
		date: '2032-01-07',
		amount: '40',
		description: 'Settings stats trip',
		category: 'Reimbursable',
		account: 'Northbank'
	});
	await page.goto('/month?month=2032-01');
	const overview = group(page, 'Overview');
	const count = group(page, 'Other').getByRole('switch', { name: 'Count Reimbursable' });
	const switchedOff = page.waitForResponse((response) => response.request().method() === 'POST');
	await count.uncheck();
	await switchedOff;
	await expect(overview).toContainText('$900');

	await page.goto('/menu/display');
	await field(page, 'Theme').selectOption({ label: 'Dark' });
	await field(page, 'Home screen').selectOption({ label: 'Transactions' });
	// Each one hides only its own part
	for (const name of ['Charts', 'Additional stats', 'Rearrange button']) {
		await page.getByRole('switch', { name }).uncheck();
	}
	expect(await overflow(page)).toBe(0);
	await save(page);
	await expect(status(page)).toHaveText('Saved.');
	// It changes at once, and is already there when a page loads
	await expect.poll(() => background(page)).not.toBe(light);
	const dark = await background(page);
	const html = await (await page.request.get('/menu/display')).text();
	expect(html).toContain('data-theme="dark"');

	await page.goto('/month?month=2032-01');
	expect(await background(page)).toBe(dark);
	await expect(grocery(page)).toContainText('$100 of $0 spent');
	await expect(grocery(page)).not.toContainText('of income');
	await expect(pie(page)).toBeHidden();
	// Still there, and still left out
	await expect(count).not.toBeChecked();
	await expect(overview).toContainText('$900');
	await expect(page.getByRole('link', { name: 'Rearrange' })).toBeHidden();
	await page.goto('/month?month=2032-01&arrange=1');
	await expect(grocery(page)).toBeVisible();
	await expect(page.getByRole('button', { name: /^Move/ })).toHaveCount(0);

	const food = page.getByRole('listitem').filter({ hasText: 'Settings stats food' });
	await page.goto('/transactions?month=2032-01');
	await expect(food).toContainText('Added by Lee');
	await page.goto('/menu/display');
	await page.getByRole('switch', { name: 'Count Reimbursable switch' }).uncheck();
	await page.getByRole('switch', { name: 'Added by' }).uncheck();
	await save(page);
	await expect(status(page)).toHaveText('Saved.');
	await page.goto('/transactions?month=2032-01');
	await expect(food).toBeVisible();
	await expect(food).not.toContainText('Added by');
	await page.goto('/month?month=2032-01');
	// Without the switch, Reimbursable counts
	await expect(count).toBeHidden();
	await expect(overview).toContainText('$860');

	await page.goto('/');
	await expect(page).toHaveURL('/transactions');
	await page.getByRole('link', { name: 'Month', exact: true }).dblclick();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('This month');
	await page.getByRole('link', { name: 'Household Budget' }).click();
	await expect(page).toHaveURL('/transactions');

	// Light wins over a dark device, and the login page goes back to following the device
	await page.goto('/menu/display');
	await field(page, 'Theme').selectOption({ label: 'Light' });
	await save(page);
	await expect.poll(() => background(page)).toBe(light);
	await page.emulateMedia({ colorScheme: 'dark' });
	expect(await background(page)).toBe(light);
	await page.getByRole('button', { name: 'Sign out' }).click();
	await expect(page.locator('html')).toHaveAttribute('data-theme', 'system');

	const other = await browser.newPage();
	await signIn(other, alex);
	await expect(other).toHaveURL('/month');
	await other.goto('/?month=2032-01');
	await expect(other).toHaveURL('/month?month=2032-01');
	await expect(pie(other)).toBeVisible();
	// It names who entered it, not who is looking
	await other.goto('/transactions?month=2032-01');
	await expect(
		other.getByRole('listitem').filter({ hasText: 'Settings stats food' })
	).toContainText('Added by Lee');
	await other.close();
});

test('changing a password signs out other devices', async ({ page, browser }) => {
	const other = await browser.newPage();
	await signIn(other, pat);
	await signIn(page, pat);
	await page.goto('/menu/user');
	const change = async (current: string, next: string, again = next) => {
		await field(page, 'Current password').fill(current);
		await field(page, 'New password').fill(next);
		await field(page, 'New password again').fill(again);
		await page.getByRole('button', { name: 'Change password' }).click();
	};
	const next = 'pat-new-password';
	await change('wrong password', next);
	await expect(page.getByText('That is not your current password.')).toBeVisible();
	await change(pat.password, next, 'something else');
	await expect(page.getByText("The new passwords don't match.")).toBeVisible();
	await change(pat.password, next);
	await expect(status(page)).toContainText('Password changed.');
	await expect(field(page, 'Current password')).toHaveValue('');

	await page.reload();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('User');
	await other.reload();
	await expect(other).toHaveURL('/login');
	await submitLogin(other, pat.username, pat.password);
	await expect(other.getByRole('alert')).toHaveText('Wrong username or password.');
	await signIn(other, { ...pat, password: next });
	await other.close();
});

test('the database is downloaded after entering the password', async ({ page, browser }) => {
	const post = (from: Page, password: string) =>
		from.request.post('/export/database', {
			form: { password },
			headers: { origin: new URL(page.url()).origin },
			maxRedirects: 0
		});
	await page.goto('/login');
	// Nobody signed out gets it, and no address opens it without the password
	expect((await post(page, robin.password)).headers().location).toBe('/login');
	await signIn(page, robin);
	expect((await page.request.get('/export/database')).status()).toBe(405);

	await page.goto('/menu/export');
	await field(page, 'Your password').fill('wrong password');
	await page.getByRole('button', { name: 'Download' }).click();
	await expect(page.getByRole('alert')).toHaveText('That is not your password.');

	await field(page, 'Your password').fill(robin.password);
	const started = page.waitForEvent('download');
	await page.getByRole('button', { name: 'Download' }).click();
	const download = await started;
	expect(download.suggestedFilename()).toMatch(/^household-budget-\d{4}-\d\d-\d\d\.db$/);
	const file = readFileSync(await download.path());
	expect(file.subarray(0, 15).toString()).toBe('SQLite format 3');
	expect(file.includes('Robin')).toBe(true);
	await expect(field(page, 'Your password')).toHaveValue('');

	// It works before scripts load, or without them
	const plain = await browser.newPage({ javaScriptEnabled: false });
	await signIn(plain, robin);
	await plain.goto('/menu/export');
	await field(plain, 'Your password').fill(robin.password);
	const again = plain.waitForEvent('download');
	await plain.getByRole('button', { name: 'Download' }).click();
	expect((await again).suggestedFilename()).toMatch(/\.db$/);
	await plain.close();
});

test('an installed iPhone app saves the database through the share sheet', async ({ page }) => {
	const shared = await actAsIPhoneApp(page, ['NotAllowedError', '']);
	await signIn(page, robin);
	await page.goto('/menu/export', { waitUntil: 'networkidle' });
	await field(page, 'Your password').fill('wrong password');
	await page.getByRole('button', { name: 'Download' }).click();
	await expect(page.getByRole('alert')).toHaveText('That is not your password.');
	expect(shared).toHaveLength(0);

	await page.waitForLoadState('networkidle');
	await field(page, 'Your password').fill(robin.password);
	await page.getByRole('button', { name: 'Download' }).click();
	await page.getByRole('button', { name: 'Save file' }).click();
	await expect.poll(() => shared.length).toBe(2);
	expect(shared[1].name).toMatch(/^household-budget-\d{4}-\d\d-\d\d\.db$/);
	expect(shared[1].text.startsWith('SQLite format 3')).toBe(true);
	await expect(page.getByRole('button', { name: 'Save file' })).toHaveCount(0);
	await expect(field(page, 'Your password')).toHaveValue('');
});

test('settings forms keep what was typed before scripts load', async ({ page }) => {
	await signIn(page);
	await delayScripts(page);
	await page.goto('/menu/accounts?add=1', { waitUntil: 'commit' });
	await field(page, 'Name').fill('Typed early');
	await field(page, 'Type').selectOption({ label: 'External' });
	await page.waitForLoadState('networkidle');
	await expect(field(page, 'Name')).toHaveValue('Typed early');
	await expect(field(page, 'Type')).toHaveValue('external');
});

test('settings forms work without JavaScript', async ({ browser }) => {
	const page = await browser.newPage({ javaScriptEnabled: false });
	await signIn(page);
	await addCategory(page, 'Test Plain');
	await page.goto('/menu/categories?add=1');
	await field(page, 'Name').fill('Test Plain');
	await field(page, 'Type').selectOption({ label: 'Expense' });
	await save(page);
	await expect(page.getByText('There is already a category')).toBeVisible();
	await expect(field(page, 'Name')).toHaveValue('Test Plain');

	await page.goto('/menu/budgets?year=2038');
	await rowLink(page, 'Test Plain').click();
	await yearForm(page, 'Test Plain').getByLabel('Amount').fill('lots');
	await save(page);
	await expect(page.getByText('Enter an amount such as 400')).toBeVisible();
	await yearForm(page, 'Test Plain').getByLabel('Amount').fill('55');
	await save(page);
	await expect(rowLink(page, 'Test Plain')).toContainText('$55 / mo');
	await page.close();
});

test('What’s new shows the notes for every version, newest first', async ({ page }) => {
	await signIn(page);
	await page.goto('/menu/whats-new');
	const versions = [...readFileSync('CHANGELOG.md', 'utf8').matchAll(/^## (\S+)/gm)];
	await expect(page.getByRole('heading', { level: 2 })).toHaveText(
		versions.map(([, version]) => `Version ${version}`)
	);
	const release = group(page, 'Version 0.7.0');
	await expect(release).toContainText('Any transaction can be marked pending.');
	await expect(page.getByRole('main')).not.toContainText(/\*\*|Changes the database/);
});
