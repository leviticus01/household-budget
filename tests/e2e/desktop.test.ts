import { expect, test, type Page } from '@playwright/test';
import { checkAccessibility, checkOpenPage, field, fillIn, overflow } from './helpers.ts';
import { todayIn } from '../../src/lib/domain/dates.ts';
import { TIME_ZONE } from '../../playwright.config.ts';
import { max, signIn } from './users.ts';

// The layout for windows from 1024 px wide

const menu = (page: Page) => page.getByRole('navigation', { name: 'Main' });

test('the menu stays on the left, and the phone’s bar is gone', async ({ page }) => {
	await signIn(page, max);
	// Hidden ones aren't found, so this also checks that there is only one
	await expect(menu(page)).toHaveCount(1);
	for (const title of ['Budget', 'Manage', 'Settings']) {
		await expect(menu(page).getByRole('list', { name: title })).toBeVisible();
	}
	await expect(menu(page).getByRole('link', { name: 'Overview' })).toHaveAttribute(
		'aria-current',
		'page'
	);

	await menu(page).getByRole('link', { name: 'Display' }).click();
	await expect(page).toHaveURL('/menu/display');
	await expect(page.getByRole('heading', { level: 1, name: 'Display' })).toBeVisible();
	await expect(menu(page).getByRole('link', { name: 'Display' })).toHaveAttribute(
		'aria-current',
		'page'
	);
	// The phone's way back to its Menu page
	await expect(page.getByRole('main').getByRole('link', { name: 'Menu' })).toBeHidden();

	// It doesn't scroll away with a long page
	await page.goto('/menu/whats-new');
	await page.mouse.move(900, 500);
	await page.mouse.wheel(0, 3000);
	await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(1000);
	await expect(menu(page).getByRole('link', { name: 'Overview' })).toBeInViewport();
	await expect(menu(page).getByRole('link', { name: 'Guide' })).toBeInViewport();
});

test('the header has Add on the left and signing out on the right', async ({ page }) => {
	await signIn(page, max);
	const header = page.getByRole('banner');
	const add = (await header.getByRole('link', { name: 'Add transaction' }).boundingBox())!;
	const title = (await header.getByRole('link', { name: 'Household Budget' }).boundingBox())!;
	const signOut = (await header.getByRole('button', { name: 'Sign out' }).boundingBox())!;
	expect(add.x).toBeLessThan(title.x);
	expect(Math.abs(title.x + title.width / 2 - 720)).toBeLessThan(10);
	expect(signOut.x + signOut.width).toBeGreaterThan(1400);
});

test('the menu reopens a page where it was left, and then starts it again', async ({ page }) => {
	await signIn(page, max);
	await page.goto('/overview?month=2035-03');
	await page.waitForLoadState('networkidle');
	await menu(page).getByRole('link', { name: 'Transactions', exact: true }).click();
	await expect(page).toHaveURL('/transactions');
	await menu(page).getByRole('link', { name: 'Overview' }).click();
	await expect(page).toHaveURL('/overview?month=2035-03');
	await menu(page).getByRole('link', { name: 'Overview' }).click();
	await expect(page).toHaveURL('/overview');
});

test('a window narrower than 1024 px gets the phone layout', async ({ page }) => {
	await signIn(page, max);
	await page.setViewportSize({ width: 1024, height: 768 });
	await expect(menu(page).getByRole('link', { name: 'Audits' })).toBeVisible();
	expect(await overflow(page)).toBe(0);
	await page.setViewportSize({ width: 1023, height: 768 });
	await expect(menu(page)).toHaveCount(1);
	await expect(menu(page).getByRole('link')).toHaveText([
		'Month',
		'Year',
		'Add',
		'Transactions',
		'Menu'
	]);
	await expect(page.getByRole('link', { name: 'Add transaction' })).toBeHidden();
});

const panel = (page: Page) => page.getByRole('complementary', { name: /transaction|question/ });
const tableRow = (page: Page, description: string) =>
	page.getByRole('row').filter({ hasText: description });
const column = (page: Page, name: string) =>
	page.getByRole('button', { name: new RegExp(`^${name}: sort and filter`) });
const chips = (page: Page) => page.getByRole('list', { name: 'Filters in use' });
const descriptions = (page: Page) => page.locator('tbody tr').getByRole('link').allInnerTexts();

async function openAdd(page: Page) {
	await page.waitForLoadState('networkidle');
	await page.getByRole('link', { name: 'Add transaction' }).click();
	await expect(field(page, 'Amount')).toBeFocused();
}
const press = (page: Page, name: string) =>
	panel(page).getByRole('button', { name, exact: true }).click();

test('adding keeps the page and its place, and can go on to another', async ({ page }) => {
	await signIn(page, max);
	await page.goto('/overview?month=2034-02');
	await openAdd(page);
	await press(page, 'Save');
	// The browser asks for what is missing
	await expect(panel(page)).toBeVisible();

	await fillIn(page, {
		amount: '12.50',
		date: '2034-02-03',
		description: 'Desk lunch',
		category: 'Food/Drink',
		account: 'Maple'
	});
	await press(page, 'Save and add another');
	await expect(page.getByRole('status')).toHaveText('Added “Desk lunch” on Fri, Feb 3, 2034.');
	await expect(field(page, 'Amount')).toBeFocused();
	await expect(field(page, 'Amount')).toHaveValue('');
	await expect(field(page, 'Description')).toHaveValue('');
	// Most likely the same day and account again
	await expect(field(page, 'Date')).toHaveValue('2034-02-03');
	await expect(field(page, 'Account').locator('option:checked')).toHaveText('Maple');

	await fillIn(page, { amount: '7.50', description: 'Desk tea', category: 'Food/Drink' });
	await press(page, 'Save');
	await expect(panel(page)).toBeHidden();
	// Still on the same page, with both in its figures
	await expect(page).toHaveURL('/overview?month=2034-02');
	await expect(page.getByRole('main')).toContainText('$20');
	await expect(page.getByRole('link', { name: 'Add transaction' })).toBeFocused();
});

test('a refused save says why and keeps what was typed', async ({ page }) => {
	await signIn(page, max);
	await page.goto('/overview?month=2034-03');
	await openAdd(page);
	await fillIn(page, {
		amount: 'twelve',
		date: '2034-03-03',
		description: 'Not a number',
		category: 'Food/Drink',
		account: 'Maple'
	});
	await press(page, 'Save');
	await expect(panel(page)).toContainText('Enter an amount such as 12.50');
	await expect(field(page, 'Amount')).toBeFocused();
	await expect(field(page, 'Description')).toHaveValue('Not a number');
	await expect(page).toHaveURL('/overview?month=2034-03');

	await page.route('**/transactions/new', (route) => route.abort());
	await fillIn(page, { amount: '12' });
	await press(page, 'Save');
	await expect(panel(page).getByRole('alert')).toContainText('may not have been saved');
	await expect(field(page, 'Amount')).toHaveValue('12');
});

test('unsaved changes are never dropped without asking', async ({ page }) => {
	await signIn(page, max);
	await openAdd(page);
	// Nothing was typed, so there is nothing to ask
	await page.keyboard.press('Escape');
	await expect(panel(page)).toBeHidden();

	await openAdd(page);
	await fillIn(page, { description: 'Half done' });
	await page.keyboard.press('Escape');
	const dialog = page.getByRole('dialog', { name: 'Drop your changes?' });
	await expect(dialog).toBeVisible();
	await dialog.getByRole('button', { name: 'Keep editing' }).click();
	await expect(field(page, 'Description')).toHaveValue('Half done');

	// Changing pages, or making the window narrow, leaves it open
	await menu(page).getByRole('link', { name: 'Display' }).click();
	await expect(page).toHaveURL('/menu/display');
	await expect(field(page, 'Description')).toHaveValue('Half done');
	await page.setViewportSize({ width: 400, height: 800 });
	await expect(field(page, 'Description')).toHaveValue('Half done');
	await page.setViewportSize({ width: 1440, height: 900 });

	await panel(page).getByRole('button', { name: 'Close' }).click();
	await dialog.getByRole('button', { name: 'Drop changes' }).click();
	await expect(panel(page)).toBeHidden();
});

test('the table edits and deletes in the panel', async ({ page }) => {
	await signIn(page, max);
	await page.goto('/transactions?month=2034-04');
	for (const [amount, description] of [
		['10', 'Panel one'],
		['20', 'Panel two']
	]) {
		await openAdd(page);
		await fillIn(page, {
			amount,
			date: '2034-04-04',
			description,
			category: 'Food/Drink',
			account: 'Maple'
		});
		await press(page, 'Save');
		await expect(tableRow(page, description)).toHaveClass(/(^| )bg-emerald/);
	}
	await expect(page.getByText('2 transactions', { exact: true })).toBeVisible();
	await expect(page.getByText('In $0 · Out $30')).toBeVisible();

	// Anywhere on the row opens it
	await tableRow(page, 'Panel one').getByText('Maple').click();
	await expect(field(page, 'Amount')).toHaveValue('10.00');
	await fillIn(page, { amount: '15', notes: undefined });
	await panel(page).getByLabel('Notes (optional)').fill('Changed here');
	// Another row asks about the changes first
	await tableRow(page, 'Panel two').getByRole('link').click();
	await page.getByRole('button', { name: 'Keep editing' }).click();
	await press(page, 'Save');
	await expect(panel(page)).toBeHidden();
	await expect(tableRow(page, 'Panel one')).toContainText('−$15');
	await expect(tableRow(page, 'Panel one')).toContainText('Changed here');
	await expect(page).toHaveURL('/transactions?month=2034-04');

	await tableRow(page, 'Panel two').getByRole('link').click();
	await press(page, 'Delete');
	await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
	await expect(tableRow(page, 'Panel two')).toHaveCount(0);
	await expect(page.getByRole('status')).toContainText('Transaction deleted.');
	await expect(panel(page)).toBeHidden();

	// From another page too, and the page shows the change
	const undo = page.getByRole('button', { name: 'Undo' });
	await undo.click();
	await expect(tableRow(page, 'Panel two')).toContainText('−$20');
	await openAdd(page);
	await fillIn(page, {
		amount: '30',
		date: '2034-04-05',
		description: 'Panel three',
		category: 'Food/Drink',
		account: 'Maple'
	});
	await press(page, 'Save and add another');
	await expect(tableRow(page, 'Panel three')).toBeVisible();
	await expect(panel(page)).toBeVisible();
	// Beside the panel, not over it
	const [notice, side] = [await undo.boundingBox(), await panel(page).boundingBox()];
	expect(notice!.x + notice!.width).toBeLessThan(side!.x);
	await menu(page).getByRole('link', { name: 'Display' }).click();
	await undo.click();
	await expect(page.getByRole('status').filter({ hasText: 'removed again' })).toBeVisible();
	await expect(panel(page)).toBeVisible();
	await page.goto('/transactions?month=2034-04');
	await expect(page.getByText('2 transactions', { exact: true })).toBeVisible();
});

test('each column sorts and filters, and filters combine', async ({ page }) => {
	await signIn(page, max);
	await page.goto('/transactions?month=2034-05');
	await openAdd(page);
	for (const [amount, description, category, account, pending] of [
		['10', 'Sorted apples', 'Grocery', 'Maple', false],
		['30', 'Sorted fuel', 'Car', 'Northbank', true],
		['20', 'Sorted bread', 'Food/Drink', 'Maple', false]
	] as const) {
		await fillIn(page, { amount, date: '2034-05-05', description, category, account });
		if (pending) await panel(page).getByLabel('Pending').check();
		await press(page, 'Save and add another');
		await expect(field(page, 'Amount')).toHaveValue('');
		await expect(tableRow(page, description)).toBeVisible();
	}
	await panel(page).getByRole('button', { name: 'Close' }).click();
	await expect
		.poll(() => descriptions(page))
		.toEqual(['Sorted bread', 'Sorted fuel', 'Sorted apples']);

	await column(page, 'Amount').click();
	await page.getByRole('button', { name: 'Largest first' }).click();
	await expect
		.poll(() => descriptions(page))
		.toEqual(['Sorted fuel', 'Sorted bread', 'Sorted apples']);
	await expect(
		page.getByRole('columnheader').filter({ has: column(page, 'Amount') })
	).toHaveAttribute('aria-sort', 'descending');
	await checkOpenPage(page);

	// Ticking several finds any of them
	await column(page, 'Category').click();
	await page.getByRole('checkbox', { name: 'Grocery' }).check();
	await page.getByRole('checkbox', { name: 'Car', exact: true }).check();
	await expect.poll(() => descriptions(page)).toEqual(['Sorted fuel', 'Sorted apples']);
	await expect(chips(page)).toContainText('Category: Grocery or Car');
	await page.keyboard.press('Escape');
	await expect(page.getByRole('checkbox', { name: 'Grocery' })).toBeHidden();
	await expect(column(page, 'Category')).toBeFocused();

	// Two columns find only what fits both
	await column(page, 'Flags').click();
	await page.getByRole('checkbox', { name: 'Pending' }).check();
	await expect.poll(() => descriptions(page)).toEqual(['Sorted fuel']);
	await expect(page.getByRole('link', { name: 'Export CSV' })).toHaveAttribute(
		'href',
		/flags=pending/
	);

	// It survives a reload, and the phone layout says what is filtered
	await page.reload();
	await expect.poll(() => descriptions(page)).toEqual(['Sorted fuel']);
	await page.setViewportSize({ width: 400, height: 800 });
	const search = page.getByRole('search');
	await expect(search).toContainText('Also filtered by Pending');
	await expect(search.getByLabel('Category').locator('option:checked')).toHaveText('2 categories');
	await expect(search.getByLabel('Sort').locator('option:checked')).toHaveText(
		'Largest amount first'
	);
	await expect(page.getByRole('listitem').filter({ hasText: 'Sorted fuel' })).toBeVisible();
	await page.setViewportSize({ width: 1440, height: 900 });

	await chips(page).getByRole('link', { name: 'Remove filter: Pending' }).click();
	await expect.poll(() => descriptions(page)).toEqual(['Sorted fuel', 'Sorted apples']);
	await page.getByRole('searchbox', { name: 'Description or notes' }).fill('apples');
	await page.keyboard.press('Enter');
	await expect.poll(() => descriptions(page)).toEqual(['Sorted apples']);
	await page.getByRole('link', { name: 'Clear all' }).click();
	await expect(chips(page).getByRole('listitem')).toHaveCount(0);

	// A mistyped amount says so instead of finding nothing
	await column(page, 'Amount').click();
	await page.getByLabel('Smallest', { exact: true }).fill('abc');
	await page.getByRole('button', { name: 'Apply' }).click();
	await expect(page.getByRole('main').getByRole('alert')).toContainText('Enter an amount');
});

test('it opens since last month, which can be cleared', async ({ page }) => {
	await signIn(page, max);
	await page.goto('/transactions');
	await expect(chips(page).getByRole('listitem')).toHaveCount(1);
	await chips(page)
		.getByRole('link', { name: /^Remove filter: Since/ })
		.click();
	await expect(page).toHaveURL('/transactions?view=search');
});

test('the panel asks which expense a repayment paid back', async ({ page }) => {
	await signIn(page, max);
	await page.goto('/transactions?month=2034-06');
	await openAdd(page);
	const entry = { date: '2034-06-06', category: 'Reimbursable', account: 'Northbank' };
	await fillIn(page, { ...entry, amount: '61.23', description: 'Panel ticket' });
	await press(page, 'Save and add another');
	await expect(tableRow(page, 'Panel ticket')).toContainText('Still owed');
	await fillIn(page, { ...entry, amount: '61.23', description: 'Panel repayment' });
	await panel(page).getByRole('switch', { name: 'Money back' }).check();
	await press(page, 'Save');
	await expect(panel(page)).toContainText('Did this pay back “Panel ticket”?');
	await checkOpenPage(page);
	await press(page, 'Yes, tick as reimbursed');
	await expect(panel(page)).toBeHidden();
	await expect(tableRow(page, 'Panel ticket')).toContainText('Reimbursed');
});

test('expected transactions are changed and matched in the panel', async ({ page }) => {
	await signIn(page, max);
	await page.goto('/menu/expected?add=1');
	await expect(panel(page)).toBeVisible();
	await fillIn(page, {
		amount: '43',
		description: 'Expected desk plant',
		category: 'Health',
		account: 'Maple'
	});
	await field(page, 'Next date').fill(todayIn(TIME_ZONE));
	await press(page, 'Save');
	await expect(tableRow(page, 'Expected desk plant')).toBeVisible();
	await page.waitForLoadState('networkidle');
	const saved = page.waitForResponse((r) => r.request().method() === 'POST');
	await page.getByRole('switch', { name: 'Show expected transactions' }).check();
	await saved;

	const waiting = page
		.getByRole('region', { name: 'Expected' })
		.getByRole('listitem')
		.filter({ hasText: 'Expected desk plant' });
	await page.goto('/transactions?view=todo');
	await page.waitForLoadState('networkidle');
	await waiting.getByRole('link', { name: 'Edit' }).click();
	await expect(field(page, 'Amount')).toHaveValue('43.00');
	await expect(page).toHaveURL('/transactions?view=todo');
	await panel(page).getByRole('button', { name: 'Close' }).click();
	await expect(waiting).toBeVisible();

	// Overview has a column for it
	await page.goto('/overview');
	const categories = page.getByRole('region', { name: 'Categories' });
	await expect(categories.getByRole('columnheader', { name: 'Expected' }).first()).toBeVisible();
	await expect(line(page, 'Health')).toContainText('$43');
	await checkOpenPage(page);
	await page.goto('/transactions?view=todo');

	// One that looks like it asks, and the next one can be typed meanwhile
	await openAdd(page);
	await fillIn(page, {
		amount: '44',
		description: 'Fern',
		category: 'Health',
		account: 'Maple'
	});
	await press(page, 'Save and add another');
	const question = panel(page).getByRole('region', { name: /Expected desk plant/ });
	await expect(question).toBeVisible();
	await fillIn(page, { description: 'Typed meanwhile' });
	await question.getByRole('button', { name: 'Yes' }).click();
	await expect(question).toHaveCount(0);
	await expect(field(page, 'Description')).toHaveValue('Typed meanwhile');
	await expect(waiting).toHaveCount(0);
});

test('To-Do ticks in the table, and All keeps its filters meanwhile', async ({ page }) => {
	await signIn(page, max);
	await page.goto('/transactions?month=2034-07');
	await openAdd(page);
	await fillIn(page, {
		amount: '5',
		date: '2034-07-07',
		description: 'Table to do',
		category: 'Food/Drink',
		account: 'Maple'
	});
	await panel(page).getByLabel('Pending').check();
	await press(page, 'Save');
	await expect(panel(page)).toBeHidden();
	const views = page.getByRole('navigation', { name: 'Transactions', exact: true });
	await views.getByRole('link', { name: /^To-Do/ }).click();
	await tableRow(page, 'Table to do').getByRole('checkbox').uncheck();
	await expect(tableRow(page, 'Table to do')).toHaveCount(0);
	await expect(page.getByText('“Table to do” is no longer pending.')).toBeVisible();
	await views.getByRole('link', { name: 'All' }).click();
	await expect(page).toHaveURL(/month=2034-07/);
	await expect(tableRow(page, 'Table to do')).toBeVisible();
});

const line = (page: Page, name: string) =>
	page
		.getByRole('region', { name: 'Categories' })
		.getByRole('row')
		.filter({ has: page.getByRole('rowheader', { name, exact: true }) });

test('Overview takes the place of Month and Year, and gives it back', async ({ page }) => {
	await signIn(page, max);
	// The first visit has no cookie yet, so the phone's page comes first
	await expect(page).toHaveURL('/overview');
	await page.goto('/month?month=2034-08');
	await expect(page).toHaveURL('/overview?month=2034-08');
	await page.goto('/year?year=2034');
	await expect(page).toHaveURL('/overview?year=2034');
	await expect(page.getByRole('combobox', { name: 'Month', exact: true })).toHaveValue('2034-01');
	await page.goto('/');
	await expect(page).toHaveURL('/overview');

	await page.goto('/overview?month=2034-08');
	await page.waitForLoadState('networkidle');
	await page.setViewportSize({ width: 800, height: 800 });
	await expect(page).toHaveURL('/month?month=2034-08');
	await page.setViewportSize({ width: 1440, height: 900 });
	await expect(page).toHaveURL('/overview?month=2034-08');
});

test('Overview shows the month beside the year, and opens what is behind a figure', async ({
	page
}) => {
	await signIn(page, max);
	await page.goto('/overview?month=2033-08');
	await openAdd(page);
	const entry = { category: 'Food/Drink', account: 'Maple' };
	for (const [amount, date, description] of [
		['30', '2033-08-08', 'Overview August'],
		['12', '2033-09-09', 'Overview September']
	]) {
		await fillIn(page, { ...entry, amount, date, description });
		await press(page, 'Save and add another');
		await expect(field(page, 'Amount')).toHaveValue('');
	}
	await panel(page).getByRole('button', { name: 'Close' }).click();

	const food = line(page, 'Food/Drink');
	await expect(food.getByRole('link', { name: 'Food/Drink in August 2033' })).toHaveText('$30');
	await expect(line(page, 'Total spending')).toContainText('$30');
	const summary = page.getByRole('region', { name: 'Monthly summary, 2033' });
	await expect(summary.getByRole('row').filter({ hasText: 'August' })).toContainText('-$30');

	// Its 12 months
	await food.getByRole('button', { name: 'Food/Drink' }).click();
	const months = page.getByRole('list', { name: 'Food/Drink in 2033, by month' });
	await expect(months.getByRole('listitem')).toHaveCount(12);
	await expect(months.getByRole('listitem').filter({ hasText: 'Sep' })).toContainText('$12');

	// It stays open in another month
	await page.getByRole('link', { name: 'Next month' }).click();
	await expect(page).toHaveURL('/overview?month=2033-09');
	await expect(months).toBeVisible();
	await expect(food.getByRole('link', { name: 'Food/Drink in September 2033' })).toHaveText('$12');
	await summary.getByRole('link', { name: 'August' }).click();
	await expect(page).toHaveURL('/overview?month=2033-08');

	await food.getByRole('link', { name: 'Food/Drink in August 2033' }).click();
	await expect.poll(() => descriptions(page)).toEqual(['Overview August']);
	await page.goBack();
	// The year hasn't started, so nothing is to date yet, but its link covers all of it
	await food.getByRole('link', { name: 'Food/Drink in 2033 to date' }).click();
	await expect.poll(() => descriptions(page)).toEqual(['Overview September', 'Overview August']);
});

/** Opens the quick choices under Display in the menu. */
async function openChoices(page: Page) {
	await menu(page).getByRole('button', { name: 'Quick display choices' }).click();
	const choices = menu(page).getByRole('group', { name: 'Quick display choices' });
	await expect(choices).toBeVisible();
	return choices;
}

test('the starting balance and the Reimbursable switch work in Overview', async ({ page }) => {
	await signIn(page, max);
	await page.goto('/overview?month=2033-10');
	await openAdd(page);
	await fillIn(page, {
		amount: '40',
		date: '2033-10-10',
		description: 'Overview ticket',
		category: 'Reimbursable',
		account: 'Northbank'
	});
	await press(page, 'Save');
	const surplus = page.getByRole('region', { name: 'Month', exact: true });
	await expect(surplus).toContainText('-$40');

	const total = page.getByRole('region', { name: 'Running total' });
	await total.getByRole('link', { name: 'Edit starting balance' }).click();
	await total.getByRole('textbox', { name: 'Starting balance' }).fill('500');
	await total.getByRole('button', { name: 'Save' }).click();
	await expect(total.getByRole('status')).toContainText('$500');
	await expect(page).toHaveURL(/\/overview\?month=2033-10/);
	await expect(total).toContainText('$460');

	await expect(page.getByRole('switch')).toHaveCount(0);
	const choices = await openChoices(page);
	const saved = page.waitForResponse((r) => r.request().method() === 'POST');
	await choices.getByRole('switch', { name: 'Count Reimbursable' }).click();
	await saved;
	await expect(total).toContainText('$500');
	await expect(surplus).toContainText('$0');
	await page.reload();
	await expect(surplus).toContainText('$0');
	await page.waitForLoadState('networkidle');
	await openChoices(page);
	await choices.getByRole('switch', { name: 'Count Reimbursable' }).click();
	await expect(surplus).toContainText('-$40');

	// Leaves no balance behind for other months
	await total.getByRole('link', { name: 'Edit starting balance' }).click();
	await total.getByRole('button', { name: 'Remove' }).click();
	await expect(total).toContainText('Not set');
});

test('categories are rearranged in Overview, and nothing else is', async ({ page }) => {
	await signIn(page, max);
	await page.goto('/overview?month=2033-11');
	await page.waitForLoadState('networkidle');
	// It starts from the menu, on any page, at the month that was shown
	await menu(page).getByRole('link', { name: 'Accounts & Categories' }).click();
	await expect(page).toHaveURL('/menu/accounts-categories');
	const choices = await openChoices(page);
	await choices.getByRole('link', { name: 'Rearrange categories' }).click();
	await expect(page).toHaveURL('/overview?month=2033-11&arrange=1');
	await expect(choices.getByRole('link', { name: 'Done rearranging' })).toBeVisible();
	const list = page.getByRole('region', { name: 'Expenses', exact: true });
	const names = async () =>
		(await list.getByRole('listitem').allInnerTexts()).map((text) => text.trim());
	await expect(list).toBeVisible();
	const before = await names();
	const saved = page.waitForResponse((r) => r.request().method() === 'POST');
	await list.getByRole('button', { name: `Move ${before[1]}`, exact: true }).press('ArrowUp');
	await saved;
	const after = [before[1], before[0], ...before.slice(2)];
	await expect.poll(names).toEqual(after);
	await expect(page.getByRole('button', { name: /card$/ })).toHaveCount(0);
	await page.getByRole('link', { name: 'Done', exact: true }).click();
	const shown = page
		.getByRole('region', { name: 'Categories' })
		.getByRole('rowheader')
		.getByRole('button');
	await expect(shown.first()).toHaveText(before[1]);
});

test('the menu’s quick choices change any page at once, and the Display page follows', async ({
	page
}) => {
	await signIn(page, max);
	await page.goto('/overview');
	await page.waitForLoadState('networkidle');
	const choices = await openChoices(page);
	const change = async (name: string) => {
		const saved = page.waitForResponse((r) => r.request().method() === 'POST');
		await choices.getByRole('switch', { name }).click();
		expect((await saved).status()).toBe(200);
	};
	const chart = page.getByRole('heading', { name: /^Income and expenses, / });
	const passed = page.getByRole('region', { name: 'Year passed' });
	await expect(chart).toBeVisible();
	await change('Charts');
	await expect(chart).toBeHidden();
	await expect(passed).toBeVisible();
	await change('Additional stats');
	await expect(passed).toBeHidden();
	await expect(page).toHaveURL('/overview');
	await checkOpenPage(page, 'Quick choices');

	// They stay open on other pages, and Display shows what was chosen
	await menu(page).getByRole('link', { name: 'Display' }).click();
	const form = page.getByRole('main');
	await expect(form.getByRole('switch', { name: 'Charts' })).not.toBeChecked();
	await change('Charts');
	await expect(form.getByRole('switch', { name: 'Charts' })).toBeChecked();
	// The phone's own settings aren't offered here, and saving keeps them
	await expect(form.getByRole('switch', { name: 'Rearrange button' })).toBeHidden();
	await expect(form.getByRole('switch', { name: 'Count Reimbursable switch' })).toBeHidden();
	await expect(form.getByRole('combobox', { name: 'Show expenses as' })).toBeHidden();
	await expect(form.getByRole('group', { name: /^Cards that start open/ })).toHaveCount(0);
	await form.getByRole('switch', { name: 'Additional stats' }).click();
	await form.getByRole('button', { name: 'Save' }).click();
	await expect(form.getByRole('status')).toHaveText('Saved.');
	await expect(choices.getByRole('switch', { name: 'Additional stats' })).toBeChecked();
	await expect(choices.getByRole('switch', { name: 'Charts' })).toBeChecked();
	await page.setViewportSize({ width: 800, height: 800 });
	await expect(form.getByRole('switch', { name: 'Rearrange button' })).toBeChecked();
	for (const card of await form
		.getByRole('group', { name: /^Cards that start open/ })
		.getByRole('switch')
		.all()) {
		await expect(card).toBeChecked();
	}
	await page.reload();
	await expect(form.getByRole('switch', { name: 'Monthly summary' })).toBeChecked();
	await expect(form.getByRole('switch', { name: 'Count Reimbursable switch' })).toBeChecked();
});

test('Shift+N adds, but not while typing', async ({ page }) => {
	await signIn(page, max);
	await page.goto('/transactions');
	await page.waitForLoadState('networkidle');
	const search = page.getByRole('searchbox', { name: 'Description or notes' });
	await search.focus();
	await page.keyboard.press('Shift+N');
	await expect(search).toHaveValue('N');
	await expect(panel(page)).toBeHidden();
	await search.blur();
	await page.keyboard.press('n');
	await expect(panel(page)).toBeHidden();
	await page.keyboard.press('Shift+N');
	await expect(field(page, 'Amount')).toBeFocused();

	// Again while one is being typed returns to it, and never asks to drop it
	await fillIn(page, { description: 'Kept' });
	await page.getByRole('heading', { level: 1 }).click();
	await page.keyboard.press('Shift+N');
	await expect(field(page, 'Amount')).toBeFocused();
	await expect(field(page, 'Description')).toHaveValue('Kept');
});

test('accounts and categories are changed side by side', async ({ page }) => {
	await signIn(page, max);
	// The first visit has no cookie until scripts start
	await page.waitForLoadState('networkidle');
	// The phone's addresses lead there, with the same one open
	await page.goto('/menu/categories?add=1');
	await expect(page).toHaveURL('/menu/accounts-categories?add=category');
	await page.goto('/menu/accounts?edit=1');
	await expect(page).toHaveURL('/menu/accounts-categories?account=1');
	await menu(page).getByRole('link', { name: 'Accounts & Categories' }).click();
	await expect(page).toHaveURL('/menu/accounts-categories');

	const accounts = page.getByRole('region', { name: 'Accounts', exact: true });
	const categories = page.getByRole('region', { name: 'Categories', exact: true });
	const [left, right] = [(await accounts.boundingBox())!, (await categories.boundingBox())!];
	expect(left.x + left.width).toBeLessThan(right.x);
	expect(Math.abs(left.y - right.y)).toBeLessThan(2);

	// A refusal stays in its own list. Nothing new is saved: other tests check whole lists.
	await categories.getByRole('link', { name: 'Add a category' }).click();
	await categories.getByLabel('Name').fill('Food/Drink');
	await categories.getByRole('combobox').selectOption('expense');
	await categories.getByRole('button', { name: 'Save' }).click();
	await expect(categories.getByLabel('Name')).toHaveAttribute('aria-invalid', 'true');
	await expect(categories.getByLabel('Name')).toHaveValue('Food/Drink');
	await expect(accounts.getByRole('textbox')).toHaveCount(0);

	// So does a save
	await accounts.getByRole('link', { name: 'Maple' }).click();
	await expect(categories.getByRole('textbox')).toHaveCount(0);
	await accounts.getByRole('button', { name: 'Save' }).click();
	await expect(accounts.getByRole('status')).toHaveText('Saved Maple.');
	await expect(categories.getByRole('status')).toHaveCount(0);
	await expect(page).toHaveURL('/menu/accounts-categories');
});

test('a link to an expected form opens the panel on a first visit too', async ({ page }) => {
	await signIn(page, max);
	// As before any visit, when nothing has told the server that the window is wide
	await page.waitForLoadState('networkidle');
	await page.context().clearCookies({ name: 'wide' });
	await page.goto('/menu/expected?add=1');
	await expect(panel(page).getByRole('heading')).toHaveText('Add expected transaction');
	await expect(page.getByRole('textbox', { name: 'Description' })).toHaveCount(1);
});

test('expected transactions are a table, edited in the panel', async ({ page }) => {
	await signIn(page, max);
	await page.goto('/menu/expected');
	await page.waitForLoadState('networkidle');
	await page.getByRole('link', { name: 'Add an expected transaction' }).click();
	await expect(field(page, 'Description')).toBeFocused();
	await fillIn(page, {
		amount: '21',
		description: 'Desk magazine',
		category: 'Health',
		account: 'Maple'
	});
	// Long enough ago to be refused
	await field(page, 'Next date').fill('2020-01-01');
	await press(page, 'Save');
	await expect(field(page, 'Next date')).toHaveAttribute('aria-invalid', 'true');
	await expect(field(page, 'Description')).toHaveValue('Desk magazine');
	await field(page, 'Next date').fill('2033-05-05');
	await press(page, 'Save');
	await expect(panel(page)).toBeHidden();
	await expect(page.getByRole('status')).toHaveText('Added “Desk magazine”.');
	const row = tableRow(page, 'Desk magazine');
	await expect(row).toContainText('$21');
	await expect(row).toContainText('May 5, 2033');

	// What was typed survives another page, and isn't dropped for another form without asking
	await row.getByRole('cell').first().click();
	await field(page, 'Amount').fill('22');
	await menu(page).getByRole('link', { name: 'Display' }).click();
	await expect(page).toHaveURL('/menu/display');
	await page.getByRole('link', { name: 'Add transaction' }).click();
	await page.getByRole('button', { name: 'Keep editing' }).click();
	await expect(field(page, 'Amount')).toHaveValue('22');
	await press(page, 'Save');
	await expect(panel(page)).toBeHidden();
	await expect(page).toHaveURL('/menu/display');
	await page.goto('/menu/expected');
	await expect(row).toContainText('$22');

	await page.waitForLoadState('networkidle');
	await row.getByRole('link', { name: 'Desk magazine' }).click();
	await press(page, 'Delete');
	await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
	await expect(row).toHaveCount(0);
	await expect(panel(page)).toBeHidden();
});

test('an audit’s comparison stays beside its steps, and the list beside the open one', async ({
	page
}) => {
	await signIn(page, max);
	for (const balance of ['1234', '5678']) {
		await page.goto('/menu/audits/new');
		await page.waitForLoadState('networkidle');
		const comparison = page.getByRole('region', { name: 'Comparison' });
		const first = page.getByRole('region', { name: 'Checking', exact: true });
		expect((await first.boundingBox())!.x).toBeLessThan((await comparison.boundingBox())!.x);
		for (const input of await page.locator('input[name^="balance-"]').all()) {
			await input.fill(balance);
		}
		await page.mouse.move(500, 500);
		await page.mouse.wheel(0, 3000);
		await expect(comparison.getByRole('button', { name: 'Save audit' })).toBeInViewport();
		await checkOpenPage(page, 'New audit');
		const decline = comparison.getByRole('radio', { name: /^Decline/ });
		if (await decline.isVisible()) await decline.check();
		await comparison.getByRole('button', { name: 'Save audit' }).click();
		await expect(page).toHaveURL(/\/menu\/audits\?open=\d+$/);
		// Nothing is left unfinished
		await page.waitForLoadState('networkidle');
		await expect(page.getByRole('link', { name: 'Start an audit' })).toBeVisible();
	}
	const list = page.getByRole('navigation', { name: 'Saved audits' });
	await expect(list.getByRole('link')).toHaveCount(2);
	// The newest is open, here and when none is asked for
	await page.goto('/menu/audits');
	await expect(list.getByRole('link').first()).toHaveAttribute('aria-current', 'true');
	const opened = page.getByRole('region', { name: /\d{4}$/ });
	await expect(opened).toContainText('$5,678');
	await page.waitForLoadState('networkidle');
	await list.getByRole('link').last().click();
	await expect(list.getByRole('link').last()).toHaveAttribute('aria-current', 'true');
	await expect(opened).toContainText('$1,234');
	await expect(opened).not.toContainText('$5,678');
	await checkOpenPage(page, 'Audits');

	for (const count of [1, 0]) {
		await page.getByRole('button', { name: 'Delete' }).click();
		await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
		await expect(list.getByRole('link')).toHaveCount(count);
	}
	await expect(page.getByRole('link', { name: 'Start an audit' })).toBeVisible();
});

const SCREENS = [
	'/overview',
	'/overview?month=2034-05',
	'/overview?month=2034-05&arrange=1',
	'/overview?month=2034-05&start=1',
	'/transactions/new',
	'/transactions',
	'/transactions?view=search&month=2039-05',
	'/transactions?view=search&min=x&category=1,2&flags=pending',
	'/transactions?view=todo',
	'/menu',
	'/menu/accounts-categories?account=1',
	'/menu/accounts-categories?category=1',
	'/menu/accounts-categories?add=account',
	'/menu/accounts-categories?add=category',
	'/menu/budgets?year=2027',
	'/menu/audits',
	'/menu/audits/new',
	'/menu/expected?add=1',
	'/menu/display',
	'/menu/user',
	'/menu/whats-new'
];

for (const colorScheme of ['light', 'dark'] as const) {
	for (const width of [1024, 1440]) {
		test.describe(`${colorScheme}, ${width} px`, () => {
			test.use({ colorScheme, viewport: { width, height: 800 } });
			test('every screen is accessible', async ({ page }) => {
				test.slow();
				await signIn(page, max);
				for (const address of SCREENS) await checkAccessibility(page, address);

				// What opens on top of a page
				await page.goto('/transactions?view=search');
				await page.waitForLoadState('networkidle');
				for (const name of ['Date', 'Category', 'Added by']) {
					await column(page, name).click();
					await checkOpenPage(page, `${name} menu`);
				}
				await openAdd(page);
				await checkOpenPage(page, 'Add panel');
			});
		});
	}
}
