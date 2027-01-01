import { expect, test, type Page } from '@playwright/test';
import { TIME_ZONE } from '../../playwright.config.ts';
import { todayIn, yearProgress } from '../../src/lib/domain/dates.ts';
import { add, delayScripts, field, overflow, rearrange, save } from './helpers.ts';
import { drew, robin, sam, signIn } from './users.ts';

// Transactions and budgets are shared. No other test uses 2020 or 2040, where every month has
// passed and none has started.

const card = (page: Page, name: string) => page.getByRole('region', { name, exact: true });
const picker = (page: Page) => page.getByRole('combobox', { name: 'Year' });
const heading = (page: Page) => page.getByRole('heading', { level: 1 });
/** A category, or a month of the monthly summary. */
const item = (page: Page, inCard: string, name: string) =>
	card(page, inCard)
		.getByRole('listitem')
		.filter({ hasText: new RegExp(`^\\s*${name}`) });

async function setBudget(page: Page, year: number, name: string, amount: string, percent = false) {
	await page.goto(`/menu/budgets?year=${year}`);
	await page.getByRole('link', { name: new RegExp(`^${name}`) }).click();
	const form = page.getByRole('form', { name: `Budget for ${name}`, exact: true });
	if (percent) {
		await form.getByLabel('Budget as').selectOption({ label: 'A percent of income' });
	}
	await form.getByLabel(percent ? 'Percent' : 'Amount').fill(amount);
	await save(page);
	await expect(page.getByRole('status')).toContainText(`Saved ${name}`);
}

test('a past year matches figures worked out by hand', async ({ page }) => {
	await signIn(page);
	await setBudget(page, 2020, 'Salary', '1000');
	await setBudget(page, 2020, 'Grocery', '100');
	await setBudget(page, 2020, 'Charity', '10', true);
	const shared = { account: 'Northbank' };
	await add(page, {
		...shared,
		date: '2020-01-05',
		amount: '3000',
		description: 'Year pay',
		category: 'Salary'
	});
	const grocery = { ...shared, category: 'Grocery' };
	await add(page, { ...grocery, date: '2020-01-10', amount: '150', description: 'Year food' });
	await add(page, { ...grocery, date: '2020-02-10', amount: '50', description: 'Year snacks' });

	await page.setViewportSize({ width: 320, height: 640 });
	await page.goto('/year?year=2020');
	await expect(page).toHaveTitle('2020 · Household Budget');
	expect(await overflow(page)).toBe(0);

	// Planned: 12 × $1,000 of income, and 12 × $100 of food + 10% of $3,000 of spending
	const toDate = card(page, 'Year to date');
	await expect(toDate).toContainText('Behind: $9,000 under planned income');
	await expect(toDate).toContainText('$3,000 received, $12,000 planned to date');
	await expect(toDate).toContainText('Ahead: $1,300 under planned spending');
	await expect(toDate).toContainText('$200 spent, $1,500 planned to date');
	await expect(toDate).toContainText(/Surplus\s+\$2,800\s+Income minus spending\s+Income\s/);
	const figures = toDate.getByRole('heading', { level: 3 });
	await expect(figures).toHaveText(['Surplus', 'Income', 'Spending']);

	const food = item(page, 'Expenses', 'Grocery');
	await expect(food).toContainText('17% used');
	await expect(food).toContainText('$200 of $1,200 spent');
	await expect(item(page, 'Expenses', 'Charity')).toContainText('$0 of $300 spent');
	await expect(item(page, 'Expenses', 'Car')).toContainText('No budget');
	await expect(card(page, 'Expenses')).toContainText('$200 of $1,500 spent');

	// Tapping a category opens its months and the other figures
	const months = food.getByRole('table', { name: 'Grocery by month' });
	await expect(months).toBeHidden();
	await food.getByText('Grocery', { exact: true }).click();
	await expect(months.getByRole('row')).toHaveCount(13);
	await expect(months.getByRole('row').nth(1)).toHaveText(/Jan\s*\$150\s*\$50 over/);
	await expect(months.getByRole('row').nth(2)).toHaveText(/Feb\s*\$50\s*\$50 left/);
	await expect(months.getByRole('row').nth(12)).toHaveText(/Dec\s*\$0\s*\$100 left/);
	await expect(food).toContainText('Annual remaining $1,000 left');
	await expect(food).toContainText('Average per month $16.67');
	expect(await overflow(page)).toBe(0);
	await food.getByText('Grocery', { exact: true }).click();
	await expect(months).toBeHidden();

	// Income says above or below plan, and going above isn't a warning
	const pay = item(page, 'Income', 'Salary');
	await expect(pay).toContainText('25% received');
	await expect(pay).toContainText('$3,000 of $12,000 received');
	await pay.getByText('Salary', { exact: true }).click();
	await expect(pay).toContainText('Annual difference $9,000 below plan');
	await expect(pay.getByRole('row').nth(1)).toHaveText(/Jan\s*\$3,000\s*\$2,000 above$/);
	await expect(card(page, 'Income')).toContainText('Total income');
	expect(await overflow(page)).toBe(0);

	const january = item(page, 'Monthly summary', 'January');
	await expect(january).toContainText('Income $3,000 of $1,000');
	await expect(january).toContainText('Expenses $150 of $400');
	await expect(january).toContainText('Surplus $2,850');
	await expect(item(page, 'Monthly summary', 'February')).toContainText('Surplus -$50');

	// The chart shows the figures of the month that was tapped
	const chart = card(page, 'Income and expenses');
	await chart.locator('[data-month="1"]').tap();
	await expect(chart).toContainText('January 2020');
	await expect(chart).toContainText(/Income\s*\$3,000\s*Expenses\s*\$150/);
});

test('change year with the tab, the arrows and the list', async ({ page }) => {
	await signIn(page);
	await add(page, {
		date: '2040-03-05',
		amount: '25',
		description: 'Year future gift',
		category: 'Giving',
		account: 'Northbank'
	});
	const nav = page.getByRole('navigation', { name: 'Main' });
	await nav.getByRole('link', { name: 'Year' }).click();
	await expect(page).toHaveURL('/year');
	await expect(nav.getByRole('link', { name: 'Year' })).toHaveAttribute('aria-current', 'page');
	const thisYear = Number(await heading(page).textContent());
	await expect(picker(page)).toHaveValue(String(thisYear));
	const { day, days, percentage } = yearProgress(todayIn(TIME_ZONE));
	const passed = card(page, 'Year to date').getByRole('heading', { name: 'Year passed' });
	await expect(passed.locator('..')).toContainText(`${percentage.toFixed(1)}%`);
	await expect(passed.locator('..')).toContainText(`Day ${day} of ${days}`);
	await expect(card(page, 'Year to date').getByRole('heading', { level: 3 })).toHaveText([
		'Surplus',
		'Year passed',
		'Income',
		'Spending'
	]);
	expect(await overflow(page)).toBe(0);

	await page.getByRole('link', { name: 'Next year' }).click();
	await expect(heading(page)).toHaveText(String(thisYear + 1));
	await page.getByRole('link', { name: 'Previous year' }).click();
	await expect(heading(page)).toHaveText(String(thisYear));
	await expect(passed).toBeVisible();

	await picker(page).selectOption({ label: '2040' });
	await expect(page).toHaveURL(/\/year\?year=2040$/);
	await expect(card(page, 'Year to date')).toContainText("2040 hasn't started");
	await expect(passed).toBeHidden();
	// It shows in its month, but isn't spent yet
	const giving = item(page, 'Expenses', 'Giving');
	await expect(giving).toContainText('$0 of $0 spent');
	await giving.getByText('Giving', { exact: true }).click();
	await expect(giving.getByRole('row').nth(3)).toHaveText(/Mar\s*\$25\s*\$25 over/);
	await expect(giving).toContainText('The months include transactions dated after today');

	await page.goBack();
	await expect(picker(page)).toHaveValue(String(thisYear));

	// A year chosen while the page is still loading is applied once it has
	await delayScripts(page);
	await page.goto('/year?year=2039', { waitUntil: 'commit' });
	await picker(page).selectOption({ label: '2040' });
	await expect(heading(page)).toHaveText('2040');
});

test('the year’s cards are put in an order that only that person sees', async ({
	page,
	browser
}) => {
	await signIn(page, drew);
	const titles = (on: Page) => on.getByRole('heading', { level: 2 });
	const usual = [
		'Year to date',
		'Income and expenses',
		'Expenses',
		'Income',
		'Other',
		'Monthly summary'
	];
	const chosen = [
		'Year to date',
		'Income and expenses',
		'Expenses',
		'Income',
		'Monthly summary',
		'Other'
	];
	await page.goto('/year?year=2041');
	await expect(titles(page)).toHaveText(usual);
	await rearrange(page);
	await expect(titles(page)).toHaveText(usual);
	expect(await overflow(page)).toBe(0);
	const saved = page.waitForResponse((response) => response.request().method() === 'POST');
	await page.getByRole('button', { name: 'Move Monthly summary card' }).press('ArrowUp');
	await expect(titles(page)).toHaveText(chosen);
	await saved;
	await page.getByRole('link', { name: 'Done' }).click();
	await expect(page).toHaveURL('/year?year=2041');
	await expect(titles(page)).toHaveText(chosen);
	await page.reload();
	await expect(titles(page)).toHaveText(chosen);

	const other = await browser.newPage();
	await signIn(other, sam);
	await other.goto('/year?year=2041');
	await expect(titles(other)).toHaveText(usual);
	await other.close();
});

test('the year works without JavaScript', async ({ browser }) => {
	const page = await browser.newPage({ javaScriptEnabled: false });
	await signIn(page);
	await page.goto('/year?year=2041');
	await picker(page).selectOption({ label: '2027' });
	await page.getByRole('button', { name: 'Go' }).click();
	await expect(heading(page)).toHaveText('2027');
	const rent = item(page, 'Expenses', 'Rent & Utilities');
	await rent.getByText('Rent & Utilities', { exact: true }).click();
	await expect(rent.getByRole('table')).toBeVisible();
	await page.close();
});

test('the year as home screen, with charts, stats and Rearrange hidden', async ({ page }) => {
	await signIn(page, robin);
	await expect(page).toHaveURL('/month');
	await page.goto('/menu/display');
	await field(page, 'Home screen').selectOption({ label: 'Year' });
	for (const name of ['Charts', 'Additional stats', 'Rearrange button']) {
		await page.getByRole('switch', { name }).uncheck();
	}
	await save(page);
	await expect(page.getByRole('status')).toHaveText('Saved.');
	await page.getByRole('link', { name: 'Household Budget' }).click();
	await expect(page).toHaveURL('/year');
	await expect(card(page, 'Year to date')).toContainText('planned to date');
	await expect(card(page, 'Income and expenses')).toBeHidden();
	await expect(page.getByRole('link', { name: 'Rearrange' })).toBeHidden();
	await expect(card(page, 'Year to date')).not.toContainText('Year passed');

	await page.getByRole('button', { name: 'Sign out' }).click();
	await signIn(page, robin);
	await expect(page).toHaveURL('/year');
});
