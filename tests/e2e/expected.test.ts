import { expect, test, type Page } from '@playwright/test';
import { addDays, addMonths, formatDay, parseDate, todayIn } from '../../src/lib/domain/dates.ts';
import { datesOf } from '../../src/lib/domain/expected.ts';
import { TIME_ZONE } from '../../playwright.config.ts';
import { checkAccessibility, field, fillIn, formField, overflow, row, save } from './helpers.ts';
import { sam, signIn } from './users.ts';

// These run one at a time, after all the others: they share a list and Sam's switch
test.describe.configure({ mode: 'serial' });

const today = todayIn(TIME_ZONE);
const overview = (page: Page) => page.getByRole('region', { name: 'Overview' });
const waiting = (page: Page) => page.getByRole('region', { name: 'Expected' });
const toDoTab = (page: Page) =>
	page.getByRole('navigation', { name: 'Transactions' }).getByRole('link', { name: /To-Do/ });
/** How many To-Do says are open. Other tests leave some when all groups share one database. */
const openCount = async (page: Page) =>
	Number((await toDoTab(page).innerText()).match(/\d+/)?.[0] ?? 0);
const categoryRow = (page: Page, card: string, name: string) =>
	page.getByRole('region', { name: card }).getByRole('listitem').filter({ hasText: name });
const cents = (text: string) =>
	Math.round(Number(text.replace(/[^\d.-]/g, '')) * 100) * (text.includes('−') ? -1 : 1);

async function setSwitch(page: Page, isOn: boolean) {
	await page.goto('/menu/expected');
	await page.waitForLoadState('networkidle');
	const control = page.getByRole('switch', { name: 'Show expected transactions' });
	if ((await control.isChecked()) !== isOn) {
		const saved = page.waitForResponse((r) => r.request().method() === 'POST');
		await control.click();
		await saved;
	}
	await page.reload();
	await expect(control).toBeChecked({ checked: isOn });
}

async function addExpected(page: Page, values: Record<string, string>) {
	await page.goto('/menu/expected?add=1');
	const { description, amount, category, account, nextDate } = values;
	await field(page, 'Description').fill(description);
	await field(page, 'Amount').fill(amount);
	await formField(page, 'Category').selectOption({ label: category });
	await formField(page, 'Account').selectOption({ label: account });
	await field(page, 'Next date').fill(nextDate);
	await save(page);
}

test('one is added in Menu, and nothing else changes while the switch is off', async ({ page }) => {
	await signIn(page, sam);
	const rent = {
		description: 'Expected rent',
		amount: '1000',
		category: 'Rent & Utilities',
		account: 'Northbank'
	};
	await addExpected(page, { ...rent, nextDate: '2020-01-01' });
	await expect(page.getByText('Choose a date in the last 31 days, or later.')).toBeVisible();
	await expect(field(page, 'Description')).toHaveValue('Expected rent');

	await field(page, 'Next date').fill(today);
	await save(page);
	await expect(page.getByRole('status')).toHaveText('Added “Expected rent”.');
	await expect(row(page, 'Expected rent')).toContainText('$1,000');
	expect(await overflow(page)).toBe(0);

	await page.goto('/month');
	await expect(overview(page)).toBeVisible();
	await expect(page.locator('main')).not.toContainText(/expected/i);
	await page.goto('/transactions?view=todo');
	await expect(waiting(page)).toHaveCount(0);
	// It isn't counted either: only the transactions listed are
	expect(await openCount(page)).toBe(await page.getByRole('main').getByRole('listitem').count());
});

test('switched on, it shows beside the real figures on Month and Year', async ({ page }) => {
	await signIn(page, sam);
	await page.goto('/month?start=1');
	await field(page, 'Starting balance').fill('5000');
	await save(page);
	await expect(page.locator('#running-total').getByRole('status')).toContainText('Saved');
	await setSwitch(page, true);

	await page.goto('/month');
	const rent = categoryRow(page, 'Expenses', 'Rent & Utilities');
	await expect(rent).toContainText('$1,000 expected,');
	await expect(rent.locator('[data-expected]')).toHaveCount(1);
	const total = page.locator('#running-total').getByText('Running total', { exact: true });
	const real = cents(await total.locator('+ p').innerText());
	const expected = cents(await total.locator('+ p + p').innerText());
	expect(real - expected).toBe(1_000_00);
	expect(await overflow(page)).toBe(0);

	// Next month starts from what this one is expected to end with, and expects another
	const { year, month } = addMonths(parseDate(today), 1);
	await page.goto(`/month?month=${year}-${String(month).padStart(2, '0')}`);
	const next = await total.locator('+ p + p').innerText();
	expect(cents(next)).toBe(expected - 1_000_00);

	await page.goto('/year');
	await expect(categoryRow(page, 'Expenses', 'Rent & Utilities').first()).toContainText(
		'expected,'
	);
	expect(await overflow(page)).toBe(0);
});

test('every screen that shows it is accessible', async ({ page }) => {
	await page.setViewportSize({ width: 320, height: 640 });
	await signIn(page, sam);
	await page.goto('/menu/expected');
	const edit = await page.getByRole('link', { name: /Expected rent/ }).getAttribute('href');
	for (const colorScheme of ['light', 'dark'] as const) {
		await page.emulateMedia({ colorScheme });
		for (const address of ['/month', '/year', '/transactions?view=todo', edit!]) {
			await checkAccessibility(page, address);
		}
	}
});

test('To-Do discards it, puts it back and creates it', async ({ page }) => {
	await signIn(page, sam);
	await page.goto('/transactions');
	const count = await openCount(page);
	expect(count).toBeGreaterThan(0);
	await toDoTab(page).click();
	await expect(waiting(page)).toContainText(`Due ${formatDay(today)}`);
	expect(await overflow(page)).toBe(0);

	await waiting(page).getByRole('button', { name: 'Discard' }).click();
	await expect(waiting(page)).toHaveCount(0);
	await page.getByRole('button', { name: 'Undo' }).click();
	await expect(waiting(page)).toContainText('Expected rent');

	await waiting(page).getByRole('button', { name: 'Create' }).click();
	await expect(page.getByRole('status')).toContainText('Transaction created');
	await expect.poll(() => openCount(page)).toBe(count - 1);

	// Deleting it makes it expected again
	await page.goto('/transactions');
	await row(page, 'Expected rent').getByRole('link').click();
	await page.getByRole('button', { name: 'Delete' }).click();
	await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
	await expect(page.getByRole('status')).toContainText('Transaction deleted');
	await expect.poll(() => openCount(page)).toBe(count);
});

test('it can be changed before it is created, but only once', async ({ page }) => {
	await signIn(page, sam);
	await page.goto('/transactions?view=todo');
	const count = await openCount(page);
	await waiting(page).getByRole('link', { name: 'Edit' }).click();
	await expect(field(page, 'Amount')).toHaveValue('1000.00');
	await expect(field(page, 'Date')).toHaveValue(today);
	const address = page.url();
	await field(page, 'Amount').fill('1012.34');
	await save(page);
	await expect(row(page, 'Expected rent')).toContainText('$1,012.34');
	await expect.poll(() => openCount(page)).toBe(count - 1);

	// Someone who had it open too
	await page.goto(address);
	await fillIn(page, {
		amount: '1000',
		description: 'Entered twice',
		category: 'Rent & Utilities',
		account: 'Northbank'
	});
	await save(page);
	await expect(page.getByRole('alert')).toContainText('has been dealt with');
	await expect(field(page, 'Description')).toHaveValue('Entered twice');
});

test('a transaction that looks like one asks before marking it', async ({ page }) => {
	await signIn(page, sam);
	const due = addDays(today, 2);
	await addExpected(page, {
		description: 'Expected gym',
		amount: '30',
		category: 'Health',
		account: 'Maple',
		nextDate: due
	});
	await expect(page.getByRole('status')).toContainText('Added');

	const enter = async (description: string) => {
		await page.goto('/transactions/new');
		await fillIn(page, { amount: '31', description, category: 'Health', account: 'Maple' });
		await save(page);
		await expect(row(page, description)).toBeVisible();
	};
	const question = page.getByRole('region', { name: 'Is this your expected “Expected gym”?' });

	await enter('Unrelated class');
	await expect(question).toBeInViewport({ ratio: 1 });
	await question.getByRole('link', { name: 'No' }).click();
	await expect(question).toHaveCount(0);

	await enter('Gym downtown');
	await expect(question).toContainText(formatDay(due));
	await question.getByRole('button', { name: 'Yes' }).click();
	await expect(page.getByRole('status')).toContainText('marked as entered');
	await expect(question).toHaveCount(0);

	const schedule = {
		firstDate: due,
		frequency: 'monthly',
		secondDay: null,
		endDate: null
	} as const;
	const next = datesOf(schedule, addDays(due, 40))[1];
	await page.goto('/menu/expected');
	await expect(row(page, 'Expected gym')).toContainText(`next ${formatDay(next)}`);
});

test('its account and category are kept until it is deleted', async ({ page }) => {
	await signIn(page, sam);
	await page.goto('/menu/accounts');
	await page.getByRole('link', { name: /^Maple/ }).click();
	await page.getByRole('button', { name: 'Archive' }).click();
	await page.getByRole('dialog').getByRole('button', { name: 'Archive' }).click();
	await expect(page.getByRole('alert')).toContainText('Expected transactions use it');

	await page.goto('/menu/expected');
	await page.getByRole('link', { name: /Expected gym/ }).click();
	await page.getByRole('button', { name: 'Delete' }).click();
	await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
	await expect(page.getByRole('status')).toContainText('Deleted “Expected gym”');
});

test('twice a month asks for the other day', async ({ page }) => {
	await signIn(page, sam);
	await page.goto('/menu/expected?add=1');
	await expect(field(page, 'Also on day')).toHaveCount(0);
	await field(page, 'Repeats').selectOption({ label: 'Twice a month' });
	await field(page, 'Description').fill('Expected pay');
	await field(page, 'Amount').fill('2500');
	await formField(page, 'Category').selectOption({ label: 'Salary' });
	await formField(page, 'Account').selectOption({ label: 'Northbank' });
	await field(page, 'Next date').fill('2029-03-15');
	await field(page, 'Also on day').fill('15');
	await save(page);
	await expect(page.getByText('Enter a different day from the next date.')).toBeVisible();
	await field(page, 'Also on day').fill('31');
	await save(page);
	await expect(row(page, 'Expected pay')).toContainText('Twice a month, next Thu, Mar 15, 2029');

	// Two paychecks
	await page.goto('/month?month=2029-04');
	await expect(categoryRow(page, 'Income', 'Salary')).toContainText('$5,000 expected,');
});

test('To-Do works without JavaScript, and switching off hides everything', async ({
	browser,
	page
}) => {
	await signIn(page, sam);
	await addExpected(page, {
		description: 'Expected toll',
		amount: '4',
		category: 'Car',
		account: 'Northbank',
		nextDate: today
	});
	await expect(page.getByRole('status')).toContainText('Added');

	const context = await browser.newContext({ javaScriptEnabled: false });
	const plain = await context.newPage();
	await signIn(plain, sam);
	await plain.goto('/transactions?view=todo');
	await waiting(plain).getByRole('button', { name: 'Discard' }).click();
	await expect(waiting(plain)).toHaveCount(0);
	await plain.getByRole('button', { name: 'Undo' }).click();
	await waiting(plain).getByRole('button', { name: 'Create' }).click();
	await expect(waiting(plain)).toHaveCount(0);
	await context.close();

	await setSwitch(page, false);
	await page.goto('/month');
	await expect(overview(page)).toBeVisible();
	await expect(page.locator('main')).not.toContainText(/ expected/);
	await page.goto('/year');
	await expect(page.locator('main')).not.toContainText(/expected/);
});
