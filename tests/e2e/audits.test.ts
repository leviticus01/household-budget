import { expect, test, type Page } from '@playwright/test';
import { formatDay, todayIn } from '../../src/lib/domain/dates.ts';
import { TIME_ZONE } from '../../playwright.config.ts';
import { add, delayScripts, field, openMore, fillIn, overflow, row, save } from './helpers.ts';
import { drew, signIn } from './users.ts';

// These run after all the others, one at a time: they share the current month's running total
test.describe.configure({ mode: 'serial' });

const today = todayIn(TIME_ZONE);
const comparison = (page: Page) => page.getByRole('region', { name: 'Comparison' });
const saved = (page: Page) => page.getByRole('region', { name: 'Saved audits' });
const saveAudit = (page: Page) => page.getByRole('button', { name: 'Save audit' }).click();
const overviewTotal = (page: Page) =>
	page
		.getByRole('region', { name: 'Overview' })
		.getByText('Running total', { exact: true })
		.locator('+ p');

async function setStart(page: Page, amount: string) {
	await page.goto('/month?start=1');
	await field(page, 'Starting balance').fill(amount);
	await save(page);
	await expect(page.locator('#running-total').getByRole('status')).toContainText('Saved');
}

/** Opens a new audit with this much in Northbank, and nothing in or owed on the others. */
async function startAudit(page: Page, northbank: string) {
	await page.goto('/settings/audits');
	await page.getByRole('link', { name: 'Start an audit' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('New audit');
	await expect(comparison(page)).toContainText('Enter every balance');
	for (const input of await page.locator('input[name^="balance-"]').all()) await input.fill('0');
	await field(page, 'Northbank').fill(northbank);
}

/** The running total in cents, as the audit shows it. */
async function runningTotal(page: Page): Promise<number> {
	const text = await comparison(page)
		.getByText('Running total', { exact: true })
		.locator('+ dd')
		.innerText();
	return Math.round(Number(text.replace(/[$,]/g, '')) * 100);
}
const dollars = (cents: number) => (cents / 100).toFixed(2);

test('an audit with pending amounts updates the starting balance when accepted', async ({
	page
}) => {
	await signIn(page);
	await setStart(page, '50000');
	await page.goto('/transactions/new');
	await fillIn(page, {
		date: today,
		amount: '50',
		description: 'Audit pending groceries',
		category: 'Grocery',
		account: 'Maple'
	});
	await openMore(page);
	await page.getByLabel('Pending', { exact: true }).check();
	await save(page);
	await expect(row(page, 'Audit pending groceries')).toBeVisible();
	await add(page, {
		date: today,
		amount: '80',
		description: 'Audit card payment',
		category: 'CC payments',
		from: 'Northbank',
		to: 'Maple'
	});
	await page.goto('/month');
	const shown = await overviewTotal(page).innerText();

	await startAudit(page, '1');
	await expect(comparison(page)).toContainText(`Running total ${shown}`);
	const total = await runningTotal(page);

	// The bank has $100 more than it should, once the $50 is taken off
	await field(page, 'Northbank').fill(dollars(total + 150_00));
	await expect(comparison(page)).toContainText('Your accounts have $150 more');
	await page.getByRole('checkbox', { name: 'Audit pending groceries' }).check();
	await expect(comparison(page)).toContainText('Pending on credit cards -$50');
	await expect(comparison(page)).toContainText('Your accounts have $100 more');

	// Both sides of a card payment cancel out, and either can be added alone
	await page.getByText('Other transactions since last month').click();
	const payment = page.getByRole('checkbox', { name: 'Audit card payment' });
	await expect(payment).toHaveCount(2);
	await payment.first().check();
	await expect(comparison(page)).toContainText('Your accounts have $20 more');
	await payment.last().check();
	await expect(comparison(page)).toContainText('Your accounts have $100 more');

	await page.getByRole('button', { name: 'Add an amount' }).click();
	await expect(field(page, 'Pending amount')).toBeFocused();
	await field(page, 'Pending amount').fill('30');
	await expect(comparison(page)).toContainText('Your accounts have $130 more');
	await field(page, 'What it is').selectOption({ label: 'Credit card: charge (subtracts)' });
	await expect(comparison(page)).toContainText('Your accounts have $70 more');
	await page.setViewportSize({ width: 320, height: 640 });
	expect(await overflow(page)).toBe(0);

	await page.getByRole('radio', { name: 'Accept: change it from $50,000 to $50,070' }).check();
	await saveAudit(page);
	await expect(page).toHaveURL(/\/settings\/audits\?open=\d+$/);
	await expect(saved(page).getByRole('link').first()).toBeInViewport();
	await expect(saved(page)).toContainText('$70 more');
	await expect(saved(page)).toContainText('By Alex · starting balance updated');
	await expect(saved(page)).toContainText('starting balance was changed from $50,000 to $50,070.');
	await expect(saved(page)).toContainText('Audit pending groceries');
	expect(await overflow(page)).toBe(0);

	// The running total now matches what the accounts really hold
	await page.goto('/month');
	const start = page.locator('#running-total');
	await expect(start).toContainText('$50,070');
	const changedBy = start.getByText(`Changed by audit on ${formatDay(today)}.`);
	await expect(changedBy).toBeHidden();
	await start.locator('summary').click();
	await expect(changedBy).toBeVisible();
	expect(await overflow(page)).toBe(0);
	// Saving it left no draft behind, so this one starts empty
	await startAudit(page, dollars(total + 70_00));
	await expect(comparison(page)).toContainText('The running total matches your accounts.');
	await expect(page.getByRole('radio')).toHaveCount(0);
});

test('declining keeps the starting balance, and discarding saves nothing', async ({ page }) => {
	await signIn(page);
	await setStart(page, '60000');
	await page.goto('/settings/audits');
	const before = await saved(page).getByRole('listitem').count();

	await startAudit(page, '5');
	await page.getByRole('radio', { name: /^Accept/ }).check();
	await page.getByRole('link', { name: 'Discard' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Audits');
	await expect(saved(page).getByRole('listitem')).toHaveCount(before);
	await page.goto('/month');
	await expect(page.locator('#running-total')).toContainText('$60,000');

	await startAudit(page, '-5');
	await expect(comparison(page)).toContainText('Enter every balance');
	await saveAudit(page);
	await expect(page.getByText('without a minus sign')).toBeVisible();
	await expect(field(page, 'Northbank')).toBeFocused();
	await expect(field(page, 'Northbank')).toHaveValue('-5');
	await field(page, 'Northbank').fill('5');
	await page.getByRole('radio', { name: /^Decline/ }).check();
	await saveAudit(page);
	await expect(saved(page)).toContainText('starting balance was left as it was');
	await page.goto('/month');
	await expect(page.locator('#running-total')).toContainText('$60,000');

	await page.goto('/settings/audits');
	await saved(page).getByRole('link').first().click();
	await page.getByRole('button', { name: 'Delete' }).click();
	await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
	await expect(page.getByRole('status')).toContainText('Deleted the audit from');
	await expect(saved(page).getByRole('link')).toHaveCount(before ? 1 : 0);
});

test('figures that changed meanwhile are shown again before saving', async ({ page, browser }) => {
	await signIn(page);
	await setStart(page, '70000');
	await startAudit(page, '5');
	const total = await runningTotal(page);
	await page.getByRole('radio', { name: /^Accept/ }).check();

	const other = await browser.newPage();
	await signIn(other, drew);
	await add(other, {
		date: today,
		amount: '11',
		description: 'Audit meanwhile',
		category: 'Reimbursable',
		account: 'Northbank'
	});
	// Drew leaves Reimbursable out of the surplus, and an audit never does
	await other.goto('/month');
	const count = other.getByRole('switch', { name: 'Count Reimbursable' });
	await other.waitForLoadState('networkidle');
	if (await count.isChecked()) {
		const switchedOff = other.waitForResponse((r) => r.request().method() === 'POST');
		await count.uncheck();
		await switchedOff;
	}
	await other.goto('/settings/audits/new');
	await expect(comparison(other)).toContainText('Yours in Overview leaves it out');
	await other.close();

	await saveAudit(page);
	await expect(page.getByRole('alert')).toContainText('Not saved');
	await expect.poll(() => runningTotal(page)).toBe(total - 11_00);
	await expect(field(page, 'Northbank')).toHaveValue('5');
	await expect(page.getByText('Yours in Overview leaves it out')).toHaveCount(0);
	await saveAudit(page);
	await expect(page).toHaveURL(/\/settings\/audits\?open=/);
});

test('an audit keeps what was entered before scripts load', async ({ page }) => {
	await signIn(page);
	await delayScripts(page);
	await page.goto('/settings/audits/new', { waitUntil: 'commit' });
	await field(page, 'Northbank').fill('123');
	await page.getByRole('checkbox', { name: /^Overdrawn.*Northbank$/ }).check();
	await page.getByRole('checkbox', { name: 'Audit pending groceries' }).check();
	await page.waitForLoadState('networkidle');
	await expect(field(page, 'Northbank')).toHaveValue('123');
	await expect(page.getByRole('checkbox', { name: /^Overdrawn.*Northbank$/ })).toBeChecked();
	await expect(page.getByRole('checkbox', { name: 'Audit pending groceries' })).toBeChecked();
	for (const input of await page.locator('input[name^="balance-"]').all()) {
		if ((await input.inputValue()) === '') await input.fill('0');
	}
	// The comparison uses them too
	await expect(comparison(page)).toContainText('Checking -$123');
	await expect(comparison(page)).toContainText('Pending on credit cards -$50');
});

test('an audit works without JavaScript', async ({ browser }) => {
	const page = await browser.newPage({ javaScriptEnabled: false });
	await signIn(page);
	await setStart(page, '80000');
	await startAudit(page, '5');
	await saveAudit(page);
	await expect(page.getByText('Choose one of these.')).toBeVisible();
	await expect(field(page, 'Northbank')).toHaveValue('5');
	await expect(comparison(page)).toContainText('Checking $5');
	await page.getByRole('radio', { name: /^Accept/ }).check();
	await saveAudit(page);
	await expect(saved(page)).toContainText('starting balance was changed from $80,000 to');
	await page.close();
});

test('an unfinished audit is kept until it is discarded', async ({ page }) => {
	await signIn(page);
	await setStart(page, '90000');
	await startAudit(page, '5');
	await page.getByRole('checkbox', { name: /^Overdrawn.*Northbank$/ }).check();
	await page.getByRole('checkbox', { name: 'Audit pending groceries' }).check();
	await page.getByRole('button', { name: 'Add an amount' }).click();
	await field(page, 'Pending amount').fill('30');
	await field(page, 'What it is').selectOption({ label: 'Credit card: charge (subtracts)' });
	const accept = page.getByRole('radio', { name: /^Accept/ });
	await accept.check();
	const total = await runningTotal(page);

	const expectKept = async () => {
		await expect(field(page, 'Northbank')).toHaveValue('5');
		await expect(page.getByRole('checkbox', { name: /^Overdrawn.*Northbank$/ })).toBeChecked();
		await expect(page.getByRole('checkbox', { name: 'Audit pending groceries' })).toBeChecked();
		await expect(field(page, 'Pending amount')).toHaveValue('30');
		await expect(field(page, 'What it is')).toHaveValue('credit_charge');
	};
	const tab = (name: string) =>
		page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name, exact: true });
	await tab('Month').click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('This month');
	await tab('Settings').click();
	await expectKept();
	await expect(accept).toBeChecked();
	await page.reload();
	await expectKept();
	await expect(accept).toBeChecked();

	// Accepting was for other figures
	await add(page, {
		date: today,
		amount: '12',
		description: 'Audit forgotten',
		category: 'Grocery',
		account: 'Northbank'
	});
	await page.goto('/settings/audits');
	await page.getByRole('link', { name: 'Continue your audit' }).click();
	await expectKept();
	await expect(accept).not.toBeChecked();
	expect(await runningTotal(page)).toBe(total - 12_00);

	await page.getByRole('link', { name: 'Discard' }).click();
	await page.getByRole('link', { name: 'Start an audit' }).click();
	await expect(field(page, 'Northbank')).toHaveValue('');
	await expect(field(page, 'Pending amount')).toHaveCount(0);

	// Signing out must not leave it for the next person
	await field(page, 'Northbank').fill('7');
	await page.getByRole('button', { name: 'Sign out' }).click();
	await signIn(page, drew);
	await page.goto('/settings/audits/new');
	await page.waitForLoadState('networkidle');
	await expect(field(page, 'Northbank')).toHaveValue('');
});
