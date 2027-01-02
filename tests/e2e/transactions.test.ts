import { expect, test, type Locator, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { TIME_ZONE } from '../../playwright.config.ts';
import {
	addMonths,
	formatMonth,
	monthText,
	parseDate,
	todayIn
} from '../../src/lib/domain/dates.ts';
import {
	actAsIPhoneApp,
	add,
	checkOpenPage,
	delayScripts,
	field,
	fillIn,
	more,
	openMore,
	filters,
	formField,
	overflow,
	row,
	save
} from './helpers.ts';
import { alex, sam, signIn } from './users.ts';

const view = (page: Page, name: string) =>
	page
		.getByRole('navigation', { name: 'Transactions', exact: true })
		// To-Do is followed by how many are open
		.getByRole('link', { name: new RegExp(`^${name}( \\d+ open)?$`) });

// Every test shares one database, so each uses its own descriptions and month

test('add an expense from the bottom bar', async ({ page }) => {
	await signIn(page);
	const nav = page.getByRole('navigation', { name: 'Main' });
	await expect(nav.getByRole('link')).toHaveText(['Month', 'Year', 'Add', 'Transactions', 'Menu']);
	await nav.getByRole('link', { name: 'Add' }).click();
	await expect(page).toHaveTitle('Add transaction · Household Budget');
	await expect(field(page, 'Date')).toHaveValue(todayIn(TIME_ZONE));
	expect(await overflow(page)).toBe(0);

	await fillIn(page, {
		amount: '1,234.50',
		description: 'Weekly shop',
		category: 'Grocery',
		account: 'Northbank',
		notes: 'With coupons'
	});
	await expect(field(page, 'To account')).toBeHidden();
	await save(page);

	const added = row(page, 'Weekly shop');
	await expect(added).toBeInViewport();
	await expect(added).toHaveClass(/(^| )bg-emerald/);
	await expect(added).toContainText('−$1,234.50');
	await expect(added).toContainText('Grocery · Northbank');
	await expect(added).toContainText('With coupons');
	await expect(nav.getByRole('link', { name: 'Transactions' })).toHaveAttribute(
		'aria-current',
		'page'
	);
	expect(await overflow(page)).toBe(0);
});

test('a transfer and a card payment are one row, listed under both accounts', async ({ page }) => {
	await signIn(page);
	await page.goto('/transactions/new');
	await fillIn(page, {
		amount: '300',
		date: '2027-03-10',
		description: 'Pay off Maple',
		category: 'CC payments'
	});
	await openMore(page);
	await expect(field(page, 'Notes (optional)')).toBeVisible();
	await expect(page.getByRole('switch', { name: 'Money back' })).toBeHidden();
	await fillIn(page, { from: 'Northbank', to: 'Maple' });
	// The same account can't be on both sides
	await expect(field(page, 'To account').getByRole('option', { name: 'Northbank' })).toBeDisabled();
	await save(page);
	await expect(row(page, 'Pay off Maple')).toContainText('CC payments · Northbank → Maple');
	await expect(row(page, 'Pay off Maple')).toContainText('$300');

	await page.goto('/transactions/new');
	await fillIn(page, {
		amount: '75',
		date: '2027-03-11',
		description: 'Move some money',
		category: 'Transfers',
		from: 'Voyager',
		to: 'Northbank'
	});
	await save(page);
	await expect(row(page, 'Move some money')).toContainText('Transfers · Voyager → Northbank');

	await page.goto('/transactions?month=2027-03');
	for (const account of ['Northbank', 'Maple']) {
		await filters(page).getByLabel('Account').selectOption({ label: account });
		await expect(page).toHaveURL(/account=\d/);
		await expect(row(page, 'Pay off Maple')).toHaveCount(1);
	}
	await expect(row(page, 'Move some money')).toHaveCount(0);
});

test('money set aside goes to an external account, and can come back', async ({ page }) => {
	await signIn(page);
	await page.goto('/transactions/new');
	const from = field(page, 'From account');
	const to = field(page, 'To account');
	const ira = 'Northbank IRA: Alex';

	// Ordinary spending is never offered an external account
	await fillIn(page, { category: 'Grocery', account: 'Northbank' });
	await expect(field(page, 'Account').getByRole('option', { name: ira })).toHaveCount(0);

	await fillIn(page, {
		amount: '500',
		date: '2027-02-10',
		description: 'IRA contribution',
		category: 'Investments'
	});
	// The account chosen first is kept, and only external ones can receive the money
	await expect(from.locator('option:checked')).toHaveText('Northbank');
	await expect(to.getByRole('option', { name: 'Maple' })).toBeDisabled();
	await openMore(page);
	await expect(page.getByRole('switch')).toBeHidden();
	await fillIn(page, { to: ira });
	expect(await overflow(page)).toBe(0);
	await save(page);
	await expect(row(page, 'IRA contribution')).toContainText(`Investments · Northbank → ${ira}`);
	await expect(row(page, 'IRA contribution')).toContainText('−$500');

	// Coming back: choosing an external "From" clears a "To" that no longer fits
	await page.goto('/transactions/new');
	await fillIn(page, {
		amount: '200',
		date: '2027-02-11',
		description: 'Back from savings',
		category: 'Savings',
		to: ira
	});
	await fillIn(page, { from: 'Northbank Investing: Savings' });
	await expect(to).toHaveValue('');
	await expect(to.getByRole('option', { name: ira })).toBeDisabled();
	await fillIn(page, { to: 'Northbank' });
	await save(page);
	await expect(row(page, 'Back from savings')).toContainText('+$200');

	// Going back to a card payment or an expense drops the external account
	await row(page, 'IRA contribution').getByRole('link').click();
	await formField(page, 'Category').selectOption({ label: 'CC payments' });
	await expect(to).toHaveValue('');
	await expect(to.getByRole('option', { name: ira })).toHaveCount(0);

	// The account remembered for next time is never an external one
	await page.goto('/transactions/new');
	await expect(field(page, 'Account').locator('option:checked')).toHaveText('Northbank');

	await page.goto('/transactions?month=2027-02');
	await filters(page).getByLabel('Account').selectOption({ label: ira });
	await expect(row(page, 'Back from savings')).toHaveCount(0);
	await expect(row(page, 'IRA contribution')).toHaveCount(1);
});

test('money back is entered with the switch and never a minus sign', async ({ page }) => {
	await signIn(page);
	await page.goto('/transactions/new');
	await fillIn(page, {
		amount: '-20',
		date: '2027-04-02',
		description: 'Returned shoes',
		category: 'Spending',
		account: 'Bluebird'
	});
	await save(page);
	await expect(page.getByText('without a minus sign')).toBeVisible();
	await expect(field(page, 'Amount')).toBeFocused();
	await expect(field(page, 'Description')).toHaveValue('Returned shoes');

	await fillIn(page, { amount: '20', moneyBack: true });
	await save(page);
	await expect(row(page, 'Returned shoes')).toContainText('+$20');
	await expect(row(page, 'Returned shoes')).toContainText('Money back');

	// Editing starts with the switch on and no minus sign
	await row(page, 'Returned shoes').getByRole('link').click();
	await expect(field(page, 'Amount')).toHaveValue('20.00');
	await expect(page.getByRole('switch')).toBeChecked();
});

test('a repayment offers to tick the expense it paid back', async ({ page }) => {
	await signIn(page);
	const shared = { account: 'Northbank', category: 'Reimbursable' };
	const repay = async (amount: string, description: string) => {
		await page.goto('/transactions/new');
		await fillIn(page, { ...shared, amount, description, date: '2025-08-20', moneyBack: true });
		await save(page);
		await expect(row(page, description)).toBeVisible();
	};
	await add(page, { ...shared, amount: '71.13', date: '2025-08-02', description: 'Payback train' });
	const one = page.getByRole('region', { name: 'Did this pay back “Payback train”?' });
	const train = row(page, 'Payback train');

	// Another amount asks nothing, and No changes nothing
	await repay('71.12', 'Payback short');
	await expect(page.getByRole('heading', { name: /pay back/ })).toHaveCount(0);
	await repay('71.13', 'Payback declined');
	await expect(one).toContainText('$71.13');
	await expect(one).toBeInViewport({ ratio: 1 });
	await checkOpenPage(page);
	await one.getByRole('link', { name: 'No' }).click();
	await expect(one).toHaveCount(0);
	await expect(train).not.toContainText('Reimbursed');

	await repay('71.13', 'Payback accepted');
	await one.getByRole('button', { name: 'Yes' }).click();
	await expect(page.getByRole('status')).toHaveText('“Payback train” is reimbursed.');
	await expect(one).toHaveCount(0);
	await expect(train).toContainText('Reimbursed');
	await page.getByRole('button', { name: 'Undo' }).click();
	await expect(train).not.toContainText('Reimbursed');
});

test('a repayment lists every expense of its amount, without JavaScript too', async ({
	browser
}) => {
	const page = await browser.newPage({
		javaScriptEnabled: false,
		viewport: { width: 320, height: 640 }
	});
	await signIn(page);
	const shared = { account: 'Northbank', category: 'Reimbursable', amount: '83.47' };
	await add(page, { ...shared, date: '2025-09-09', description: 'Several hotel' });
	await add(page, { ...shared, date: '2025-09-02', description: 'Several flight' });
	await page.goto('/transactions/new');
	await fillIn(page, {
		...shared,
		date: '2025-09-20',
		description: 'Several repaid',
		moneyBack: true
	});
	await save(page);
	const offer = page.getByRole('region', { name: 'Which expense did this pay back?' });
	await expect(offer.getByRole('listitem')).toHaveText([/Several flight/, /Several hotel/]);
	await expect(offer).toBeInViewport({ ratio: 1 });
	expect(await overflow(page)).toBe(0);
	await offer.getByRole('button', { name: /Several hotel/ }).click();
	await expect(page.getByRole('status')).toHaveText('“Several hotel” is reimbursed.');
	await expect(offer).toHaveCount(0);
	const listed = page.getByRole('listitem');
	await expect(listed.filter({ hasText: 'Several hotel' })).toContainText('Reimbursed');
	await expect(listed.filter({ hasText: 'Several flight' })).not.toContainText('Reimbursed');
	await page.close();
});

test('a reimbursable expense can be ticked once it is paid back', async ({ page }) => {
	await signIn(page);
	await add(page, {
		amount: '60',
		date: '2027-05-01',
		description: 'Work lunch',
		category: 'Reimbursable',
		account: 'Maple'
	});
	await row(page, 'Work lunch').getByRole('link').click();
	const tick = page.getByRole('checkbox', { name: 'Reimbursed' });
	await openMore(page);
	await expect(tick).not.toBeChecked();

	// Only the original expense has it, not the repayment and not other categories
	await page.getByRole('switch').check();
	await expect(tick).toBeHidden();
	await page.getByRole('switch').uncheck();
	await formField(page, 'Category').selectOption({ label: 'Grocery' });
	await expect(tick).toBeHidden();
	await formField(page, 'Category').selectOption({ label: 'Reimbursable' });

	await tick.check();
	await save(page);
	await expect(page.getByRole('status')).toContainText('Saved “Work lunch”');
	await expect(row(page, 'Work lunch')).toContainText('Reimbursed');
});

test('any transaction can be marked pending, which changes no amount', async ({ page }) => {
	await signIn(page);
	const tick = page.getByRole('checkbox', { name: 'Pending' });
	await page.goto('/transactions/new');
	await openMore(page);
	await expect(tick).not.toBeChecked();
	await fillIn(page, {
		amount: '45',
		date: '2047-05-10',
		description: 'Pending fuel',
		category: 'Car',
		account: 'Maple'
	});
	await tick.check();
	// It is there for every kind of category
	await formField(page, 'Category').selectOption({ label: 'CC payments' });
	await expect(tick).toBeChecked();
	await formField(page, 'Category').selectOption({ label: 'Car' });
	await formField(page, 'Account').selectOption({ label: 'Maple' });
	await save(page);
	const added = row(page, 'Pending fuel');
	await expect(added).toContainText('Pending');
	await expect(added.getByText('Pending', { exact: true })).toBeVisible();
	expect(await overflow(page)).toBe(0);
	await page.goto('/month?month=2047-05');
	const car = page.getByRole('region', { name: 'Expenses', exact: true }).getByRole('link', {
		name: 'Car'
	});
	await expect(car).toContainText('$45 of');

	await page.goto('/transactions?month=2047-05');
	await added.getByRole('link').click();
	await expect(tick).toBeChecked();
	await tick.uncheck();
	await save(page);
	await expect(page.getByRole('status')).toContainText('Saved “Pending fuel”');
	await expect(added.getByText('Pending', { exact: true })).toBeHidden();
	await page.goto('/month?month=2047-05');
	await expect(car).toContainText('$45 of');
});

test('Save is reached without scrolling, beside More, which says what is set in it', async ({
	page
}) => {
	await signIn(page);
	await page.setViewportSize({ width: 360, height: 640 });
	await page.goto('/transactions/new');
	const button = page.getByRole('button', { name: 'Save' });
	const summary = more(page).locator('summary');
	const tabs = page.getByRole('navigation', { name: 'Main' });
	const box = async (of: typeof button) => (await of.boundingBox())!;
	await expect(field(page, 'Notes (optional)')).toBeHidden();
	expect((await box(button)).y).toBe((await box(summary)).y);
	expect((await box(button)).y + (await box(button)).height).toBeLessThan((await box(tabs)).y);

	const shared = { date: '2027-05-20', category: 'Car', account: 'Northbank' };
	await fillIn(page, { ...shared, amount: '3', description: 'More wax', notes: 'For the car' });
	await page.getByRole('checkbox', { name: 'Pending' }).check();
	await expect(summary).toHaveText(/More \(2 set\)/);
	expect(await overflow(page)).toBe(0);
	// Closing it keeps and saves what it holds
	await summary.click();
	await expect(field(page, 'Notes (optional)')).toBeHidden();
	await save(page);
	await expect(row(page, 'More wax')).toContainText('For the car');

	// It opens by itself only for a transaction that uses it
	await row(page, 'More wax').getByRole('link').click();
	await expect(field(page, 'Notes (optional)')).toHaveValue('For the car');
	await expect(field(page, 'Notes (optional)')).toBeVisible();
	await add(page, { ...shared, amount: '4', description: 'Plain wash' });
	await row(page, 'Plain wash').getByRole('link').click();
	await expect(field(page, 'Amount')).toBeVisible();
	await expect(field(page, 'Notes (optional)')).toBeHidden();
	await expect(summary).toHaveText(/^\s*More\s*$/);
});

test('either person can edit a transaction in the list', async ({ page, browser }) => {
	await signIn(page, alex);
	await add(page, {
		amount: '10',
		date: '2027-06-05',
		description: 'Alex bought this',
		category: 'Grocery',
		account: 'Northbank'
	});

	const other = await browser.newPage();
	await signIn(other, sam);
	await other.goto('/transactions?month=2027-06&q=Alex+bought');
	await row(other, 'Alex bought this').getByRole('link').click();
	await expect(field(other, 'Date')).toHaveValue('2027-06-05');
	expect(await overflow(other)).toBe(0);

	// Cancelling changes nothing
	await fillIn(other, { amount: '99' });
	await other.getByRole('link', { name: 'Cancel' }).click();
	await expect(field(other, 'Amount')).toBeHidden();
	await expect(row(other, 'Alex bought this')).toContainText('−$10');

	// Turn it into a transfer, and keep the filters afterwards
	await row(other, 'Alex bought this').getByRole('link').click();
	await fillIn(other, { amount: '12.34', category: 'Transfers' });
	await fillIn(other, { from: 'Northbank', to: 'Cashback' });
	await save(other);
	await expect(other.getByRole('status')).toContainText('Sat, Jun 5, 2027');
	await expect(field(other, 'Amount')).toBeHidden();
	await expect(row(other, 'Alex bought this')).toContainText('$12.34');
	await expect(row(other, 'Alex bought this')).toContainText('Northbank → Cashback');
	await expect(filters(other).getByLabel('Text')).toHaveValue('Alex bought');
	await other.close();
});

test('a refused edit stays open with what was typed', async ({ page }) => {
	await signIn(page);
	await add(page, {
		amount: '10',
		date: '2027-06-20',
		description: 'Refused edit',
		category: 'Grocery',
		account: 'Northbank'
	});
	await row(page, 'Refused edit').getByRole('link').click();
	await fillIn(page, { amount: 'ten', notes: 'Still here' });
	await save(page);
	await expect(page.getByText('Enter an amount such as 12.50')).toBeVisible();
	await expect(field(page, 'Notes (optional)')).toHaveValue('Still here');
	await fillIn(page, { amount: '11' });
	await save(page);
	await expect(row(page, 'Refused edit')).toContainText('−$11');
	await expect(row(page, 'Refused edit')).toContainText('Still here');
});

test('deleting asks first', async ({ page }) => {
	await signIn(page);
	await add(page, {
		amount: '5',
		date: '2027-07-04',
		description: 'Entered by mistake',
		category: 'Misc',
		account: 'Northbank'
	});
	await row(page, 'Entered by mistake').getByRole('link').click();
	const dialog = page.getByRole('dialog');
	await page.getByRole('button', { name: 'Delete' }).click();
	await expect(dialog).toContainText('Entered by mistake, $5 on Sun, Jul 4, 2027');
	await dialog.getByRole('button', { name: 'Keep it' }).click();
	await expect(dialog).toBeHidden();
	await expect(row(page, 'Entered by mistake')).toBeVisible();

	await page.getByRole('button', { name: 'Delete' }).click();
	await dialog.getByRole('button', { name: 'Delete' }).click();
	await expect(page.getByRole('status')).toHaveText('Transaction deleted.');
	await expect(row(page, 'Entered by mistake')).toHaveCount(0);
	await page.reload();
	await expect(row(page, 'Entered by mistake')).toHaveCount(0);
});

test('adding, editing and deleting can be undone from the banner', async ({ page }) => {
	await signIn(page);
	const banner = page.getByRole('status');
	const undo = page.getByRole('button', { name: 'Undo' });
	const lunch = row(page, 'Undo lunch');
	const shared = { amount: '5', date: '2027-07-06', category: 'Misc', account: 'Northbank' };
	await add(page, { ...shared, description: 'Undo lunch' });
	await expect(banner).toHaveText('Added “Undo lunch” on Tue, Jul 6, 2027.');
	await expect(undo).toBeInViewport({ ratio: 1 });
	await checkOpenPage(page);

	// It is said once, and stays away after a reload
	await page.reload();
	await expect(lunch).toBeVisible();
	await expect(banner).toHaveCount(0);

	await lunch.getByRole('link').click();
	await fillIn(page, { amount: '6.50' });
	await save(page);
	await expect(lunch).toContainText('+$6.50');
	await undo.click();
	await expect(banner).toHaveText('“Undo lunch” is as it was before.');
	await expect(lunch).toContainText('+$5');
	await expect(undo).toHaveCount(0);

	// It goes along to another page, and works from there
	await lunch.getByRole('link').click();
	await page.getByRole('button', { name: 'Delete' }).click();
	await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
	await expect(lunch).toHaveCount(0);
	const bar = page.getByRole('navigation', { name: 'Main' });
	await bar.getByRole('link', { name: 'Month' }).click();
	await expect(page).toHaveURL(/\/month/);
	await undo.click();
	await expect(banner).toHaveText('“Undo lunch” put back.');
	await expect(page).toHaveURL(/\/month/);
	await bar.getByRole('link', { name: 'Transactions' }).click();
	await expect(lunch).toContainText('+$5');
});

test('the banner leaves by itself, and never covers Save on the form', async ({ page }) => {
	await page.clock.install();
	await signIn(page);
	await add(page, {
		amount: '5',
		date: '2027-07-07',
		description: 'Undo later',
		category: 'Misc',
		account: 'Northbank'
	});
	const banner = page.getByRole('status');
	await expect(banner).toContainText('Undo later');
	await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Add' }).click();
	const button = page.getByRole('button', { name: 'Save' });
	await expect(button).toBeVisible();
	const [save, notice] = [await button.boundingBox(), await banner.boundingBox()];
	expect(notice!.y + notice!.height).toBeLessThan(save!.y);
	await checkOpenPage(page);

	// Not while the keyboard is on it
	await page.getByRole('button', { name: 'Undo' }).focus();
	await page.clock.runFor(20_000);
	await expect(banner).toBeVisible();
	await field(page, 'Amount').focus();
	await page.clock.runFor(2000);
	await expect(banner).toHaveCount(0);
});

test('undoing is refused once someone else has changed it', async ({ page, browser }) => {
	await signIn(page);
	await add(page, {
		amount: '5',
		date: '2027-07-08',
		description: 'Undo shared',
		category: 'Misc',
		account: 'Northbank'
	});
	const other = await browser.newPage();
	await signIn(other, sam);
	await other.goto(page.url());
	await row(other, 'Undo shared').getByRole('link').click();
	await fillIn(other, { amount: '7' });
	await save(other);
	await expect(row(other, 'Undo shared')).toContainText('+$7');
	await other.close();

	await page.getByRole('button', { name: 'Undo' }).click();
	await expect(page.getByRole('status')).toHaveText(
		'Not undone, because it has been changed since.'
	);
	await expect(row(page, 'Undo shared')).toContainText('+$7');
});

test('undoing works without JavaScript', async ({ browser }) => {
	const page = await browser.newPage({ javaScriptEnabled: false });
	await signIn(page);
	await add(page, {
		amount: '5',
		date: '2025-07-09',
		description: 'Undo plainly',
		category: 'Misc',
		account: 'Northbank'
	});
	await page.getByRole('button', { name: 'Undo' }).click();
	await expect(page.getByRole('status')).toHaveText('“Undo plainly” removed again.');
	await expect(page).toHaveURL(/month=2025-07/);
	await expect(row(page, 'Undo plainly')).toHaveCount(0);
	await page.close();
});

test('editing something the other person just deleted says so', async ({ page, browser }) => {
	await signIn(page);
	await add(page, {
		amount: '5',
		date: '2027-07-20',
		description: 'Deleted elsewhere',
		category: 'Car',
		account: 'Northbank'
	});
	await row(page, 'Deleted elsewhere').getByRole('link').click();
	await expect(field(page, 'Amount')).toBeVisible();

	const other = await browser.newPage();
	await signIn(other, sam);
	await other.goto(page.url());
	await other.getByRole('button', { name: 'Delete' }).click();
	await other.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
	await expect(other.getByRole('status')).toHaveText('Transaction deleted.');
	await other.close();

	await save(page);
	await expect(page.getByRole('alert')).toHaveText('That transaction has already been deleted.');
	await expect(row(page, 'Deleted elsewhere')).toHaveCount(0);
});

test('filter by month, account, category and text', async ({ page }) => {
	await signIn(page);
	const shared = { amount: '1', account: 'Skyline', category: 'Travel' };
	await add(page, { ...shared, date: '2027-08-31', description: 'Filter August' });
	await add(page, { ...shared, date: '2027-09-01', description: 'Filter flight' });
	await add(page, {
		...shared,
		date: '2027-09-30',
		description: 'Filter dividend',
		category: 'Misc',
		account: 'Northbank',
		notes: 'from the brokerage'
	});

	const names = page.getByRole('listitem').filter({ hasText: 'Filter ' });
	await page.goto('/transactions');
	await expect(filters(page)).toBeHidden();
	await view(page, 'Search').click();
	await filters(page).getByLabel('Month').selectOption({ label: 'September 2027' });
	await expect(names).toHaveCount(2);
	await filters(page).getByLabel('Account').selectOption({ label: 'Skyline' });
	await expect(names).toHaveCount(1);
	await expect(names).toContainText('Filter flight');
	await filters(page).getByLabel('Account').selectOption({ label: 'All' });
	await filters(page).getByLabel('Category').selectOption({ label: 'Misc' });
	await expect(names).toHaveCount(1);
	await expect(names).toContainText('Filter dividend');

	await filters(page).getByRole('link', { name: 'Clear' }).click();
	await expect(filters(page).getByLabel('Category')).toHaveValue('');
	await expect(filters(page).getByLabel('Month')).toHaveValue('all');
	await expect(names).toHaveCount(3);
	await filters(page).getByLabel('Text').fill('BROKERAGE');
	await filters(page).getByLabel('Text').press('Enter');
	await expect(names).toHaveCount(1);
	await expect(names).toContainText('Filter dividend');

	await page.goBack();
	await expect(names).toHaveCount(3);
	await expect(filters(page).getByLabel('Text')).toHaveValue('');
	await filters(page).getByLabel('Text').fill('no such thing');
	await filters(page).getByRole('button', { name: 'Search' }).click();
	await expect(page.getByText('No transactions match.')).toBeVisible();
});

test('search by amount, pending and reimbursed, oldest first', async ({ page }) => {
	await signIn(page);
	const shared = { account: 'Northbank', category: 'Reimbursable' };
	await add(page, { ...shared, amount: '20', date: '2027-04-02', description: 'Sift hotel' });
	await add(page, { ...shared, amount: '30.50', date: '2027-04-03', description: 'Sift taxi' });
	await add(page, {
		...shared,
		amount: '45',
		date: '2027-04-04',
		description: 'Sift repaid',
		moneyBack: true
	});
	const names = page.getByRole('listitem').filter({ hasText: 'Sift ' });
	const search = filters(page);
	await page.goto('/transactions?view=search&month=2027-04&q=sift');
	await expect(names).toContainText(['Sift repaid', 'Sift taxi', 'Sift hotel']);
	await search.getByLabel('Sort').selectOption({ label: 'Oldest first' });
	await expect(names).toContainText(['Sift hotel', 'Sift taxi', 'Sift repaid']);
	expect(await overflow(page)).toBe(0);

	await search.getByText('Dates, amounts and status').click();
	await search.getByLabel('Smallest amount').fill('30');
	await search.getByLabel('Largest amount').fill('45');
	await search.getByLabel('Largest amount').press('Enter');
	await expect(names).toContainText(['Sift taxi', 'Sift repaid']);
	// The longer list before the search also has those two, in that order
	await expect(names).toHaveCount(2);
	await search.getByLabel('Smallest amount').fill('lots');
	await search.getByRole('button', { name: 'Search' }).click();
	await expect(search).toContainText('Enter an amount, such as 25');
	await expect(search.getByLabel('Smallest amount')).toHaveValue('lots');
	await search.getByLabel('Smallest amount').fill('');
	await search.getByLabel('Largest amount').fill('');
	await search.getByLabel('Reimbursed').selectOption({ label: 'Still owed' });
	await expect(names).toContainText(['Sift hotel', 'Sift taxi']);
	await expect(names).toHaveCount(2);
	await search.getByLabel('Pending').selectOption({ label: 'Pending' });
	await expect(names).toHaveCount(0);
	await expect(search.getByLabel('Smallest amount')).toBeVisible();
	expect(await overflow(page)).toBe(0);

	// Search keeps its filters while another view is open, and editing keeps them too
	await search.getByLabel('Pending').selectOption({ label: 'Any' });
	await expect(names).toHaveCount(2);
	const place = page.url();
	await view(page, 'Recent').click();
	await expect(page).toHaveURL('/transactions');
	await view(page, 'Search').click();
	await expect(names).toHaveCount(2);
	await expect(search.getByLabel('Sort')).toHaveValue('oldest');
	expect(new URL(place).searchParams.get('reimbursed')).toBe('no');
	await names.first().getByRole('link').click();
	await save(page);
	await expect(names).toHaveCount(2);
});

test('search a range of dates, which replaces the month', async ({ page }) => {
	await signIn(page);
	const shared = { amount: '7', account: 'Northbank', category: 'Health' };
	for (const date of ['2037-05-14', '2037-05-15', '2037-06-10', '2037-06-11']) {
		await add(page, { ...shared, date, description: `Span ${date}` });
	}
	const names = page.getByRole('listitem').filter({ hasText: 'Span ' });
	const search = filters(page);
	await page.goto('/transactions?view=search&month=2037-06&q=span');
	await expect(names).toHaveCount(2);
	await search.getByText('Dates, amounts and status').click();
	await search.getByLabel('From date').fill('2037-05-15');
	await search.getByLabel('To date').fill('2037-06-10');
	await search.getByRole('button', { name: 'Search' }).click();
	await expect(names).toContainText(['Span 2037-06-10', 'Span 2037-05-15']);
	await expect(names).toHaveCount(2);
	await expect(search.getByLabel('Month')).toHaveValue('all');
	expect(await overflow(page)).toBe(0);

	// They are still there, and in view, after a reload
	await page.reload();
	await expect(search.getByLabel('From date')).toBeVisible();
	await expect(search.getByLabel('From date')).toHaveValue('2037-05-15');
	await expect(names).toHaveCount(2);

	await search.getByLabel('To date').fill('2037-05-01');
	await search.getByRole('button', { name: 'Search' }).click();
	await expect(search).toContainText('This is before the first date.');
	await expect(names).toHaveCount(0);

	// One end is enough
	await search.getByLabel('To date').fill('');
	await search.getByRole('button', { name: 'Search' }).click();
	await expect(names).toHaveCount(3);

	// Choosing a month clears the dates
	await search.getByLabel('Month').selectOption({ label: 'May 2037' });
	await expect(names).toContainText(['Span 2037-05-15', 'Span 2037-05-14']);
	await expect(names).toHaveCount(2);
	await expect(search.getByLabel('From date')).toHaveValue('');
	await expect(search.getByLabel('Month')).toHaveValue('2037-05');
});

test('export a search as CSV', async ({ page }) => {
	await signIn(page);
	const shared = { amount: '8', account: 'Northbank', category: 'Giving' };
	await add(page, { ...shared, date: '2041-03-01', description: 'Ledger, first' });
	await add(page, { ...shared, date: '2041-03-02', description: 'Ledger second', notes: '=1+1' });
	await add(page, { ...shared, date: '2041-04-01', description: 'Ledger later' });
	const link = page.getByRole('link', { name: 'Export CSV' });
	await page.goto('/transactions');
	await expect(link).toHaveCount(0);
	await page.goto('/transactions?view=search&month=2041-03&q=ledger&sort=oldest');
	const downloading = page.waitForEvent('download');
	await link.click();
	const download = await downloading;
	expect(download.suggestedFilename()).toBe(`transactions-${todayIn(TIME_ZONE)}.csv`);
	expect(readFileSync(await download.path(), 'utf8')).toBe(
		[
			'\uFEFFDate,Description,Category,Type,Account,To account,Amount,Running total change,Pending,Reimbursed,Notes',
			'2041-03-01,"Ledger, first",Giving,Expense,Northbank,,-8.00,-8.00,No,No,',
			"2041-03-02,Ledger second,Giving,Expense,Northbank,,-8.00,-8.00,No,No,'=1+1",
			''
		].join('\r\n')
	);
	// The page stays as it was
	await expect(filters(page).getByLabel('Text')).toHaveValue('ledger');
	expect(await overflow(page)).toBe(0);

	// Nothing found, nothing to export
	await filters(page).getByLabel('Text').fill('no such ledger');
	await filters(page).getByRole('button', { name: 'Search' }).click();
	await expect(page.getByText('No transactions match.')).toBeVisible();
	await expect(link).toHaveCount(0);

	// It needs sign-in, and leads there instead of saving that page as a file
	await page.goto('/transactions?view=search&month=2041-03&q=ledger');
	await page.context().clearCookies();
	await link.click();
	await expect(page).toHaveURL('/login');
});

test('an installed iPhone app saves the CSV through the share sheet', async ({ page }) => {
	const shared = await actAsIPhoneApp(page, ['', 'AbortError', 'NotAllowedError', '', 'DataError']);
	let downloads = 0;
	page.on('download', () => downloads++);
	await signIn(page);
	await add(page, {
		amount: '8',
		account: 'Northbank',
		category: 'Giving',
		date: '2041-05-01',
		description: 'Shared ledger'
	});
	const address = '/transactions?view=search&month=2041-05&q=shared';
	await page.goto(address, { waitUntil: 'networkidle' });
	const link = page.getByRole('link', { name: 'Export CSV' });
	const problem = page.getByRole('main').getByRole('alert');

	await link.click();
	await expect.poll(() => shared.length).toBe(1);
	expect(shared[0].name).toBe(`transactions-${todayIn(TIME_ZONE)}.csv`);
	expect(shared[0].text).toContain('Shared ledger');

	// Closing the share sheet says nothing
	await link.click();
	await expect.poll(() => shared.length).toBe(2);
	await expect(link).toBeVisible();
	await expect(problem).toHaveCount(0);

	// When iOS wants another tap, the file is kept for it
	await link.click();
	await page.getByRole('button', { name: 'Save CSV' }).click();
	await expect.poll(() => shared.length).toBe(4);
	expect(shared[3]).toEqual(shared[2]);

	await link.click();
	await expect(problem).toHaveText('The file could not be saved. Try again.');
	expect(await overflow(page)).toBe(0);
	await page.route('**/export/transactions?*', (route) => route.abort());
	await link.click();
	await expect(problem).toContainText('Check your connection');
	await page.unroute('**/export/transactions?*');
	expect(downloads).toBe(0);
	await expect(page).toHaveURL(address);

	// Once the session has ended, it leads to signing in
	await page.context().clearCookies();
	await link.click();
	await expect(page).toHaveURL('/login');
	expect(shared).toHaveLength(5);
});

test('Recent shows this month and last month, then earlier ones on request', async ({ page }) => {
	await signIn(page);
	const today = todayIn(TIME_ZONE);
	const monthsAgo = (count: number) => addMonths(parseDate(today), -count);
	const shared = { amount: '3', account: 'Northbank', category: 'Giving' };
	const added = [0, 1, 2].map((count) => ({
		date: count === 0 ? today : `${monthText(monthsAgo(count))}-01`,
		description: `Recent gift ${count}`
	}));
	// The oldest one opens in Search, because Recent doesn't reach back that far
	for (const { date, description } of added) await add(page, { ...shared, date, description });
	await expect(page).toHaveURL(/view=search/);
	await expect(filters(page).getByLabel('Month')).toHaveValue(monthText(monthsAgo(2)));

	const names = page.getByRole('listitem').filter({ hasText: 'Recent gift' });
	await view(page, 'Recent').click();
	await expect(names).toContainText(['Recent gift 0', 'Recent gift 1']);
	await expect(names).toHaveCount(2);
	await expect(page.getByText(`since ${formatMonth(monthsAgo(1))}`)).toBeVisible();
	await page.getByRole('link', { name: `Show ${formatMonth(monthsAgo(2))}` }).click();
	await expect(names).toContainText(['Recent gift 0', 'Recent gift 1', 'Recent gift 2']);
	expect(await overflow(page)).toBe(0);
});

test('To-Do lists what is pending or owed until it is ticked off', async ({ page }) => {
	await signIn(page);
	const shared = { amount: '12', account: 'Maple' };
	await add(page, {
		...shared,
		date: '2027-04-11',
		description: 'Errand train',
		category: 'Reimbursable'
	});
	await add(page, {
		...shared,
		// Not the same as an expense, which would ask whether it paid that back
		amount: '12.01',
		date: '2027-04-12',
		description: 'Errand refund',
		category: 'Reimbursable',
		moneyBack: true
	});
	await add(page, { ...shared, date: '2027-04-13', description: 'Errand done', category: 'Car' });
	// One that is both
	await page.goto('/transactions/new');
	await fillIn(page, {
		...shared,
		date: '2027-04-14',
		description: 'Errand hotel',
		category: 'Reimbursable'
	});
	await openMore(page);
	await page.getByRole('checkbox', { name: 'Pending' }).check();
	await save(page);
	await expect(row(page, 'Errand hotel')).toContainText('Pending');

	await view(page, 'To-Do').click();
	const names = page.getByRole('listitem').filter({ hasText: 'Errand ' });
	const tick = (name: string, label: string) =>
		row(page, name).getByRole('checkbox', { name: label });
	await expect(names).toContainText(['Errand hotel', 'Errand train']);
	await expect(names).toHaveCount(2);
	const listed = await page.getByRole('main').getByRole('listitem').count();
	await expect(view(page, 'To-Do')).toContainText(`${listed} open`);
	await expect(tick('Errand hotel', 'Pending')).toBeChecked();
	await expect(tick('Errand hotel', 'Reimbursed')).not.toBeChecked();
	await expect(tick('Errand train', 'Pending')).toHaveCount(0);
	expect(await overflow(page)).toBe(0);

	// It stays until both are done
	await tick('Errand hotel', 'Pending').click();
	await expect(page.getByRole('status')).toHaveText('“Errand hotel” is no longer pending.');
	await expect(tick('Errand hotel', 'Pending')).toHaveCount(0);
	await tick('Errand hotel', 'Reimbursed').click();
	await expect(names).toHaveCount(1);

	// A mistaken tap can be undone
	await page.getByRole('button', { name: 'Undo' }).click();
	await expect(names).toHaveCount(2);
	await expect(tick('Errand hotel', 'Reimbursed')).not.toBeChecked();
	await expect(page.getByRole('button', { name: 'Undo' })).toBeHidden();

	// A lost connection leaves it as it was
	const list = (url: URL) => url.pathname === '/transactions';
	await page.route(list, (route) =>
		route.request().method() === 'POST' ? route.abort() : route.continue()
	);
	await tick('Errand train', 'Reimbursed').click();
	await expect(row(page, 'Errand train')).toContainText('Not saved.');
	await expect(tick('Errand train', 'Reimbursed')).not.toBeChecked();
	await page.unroute(list);
	await tick('Errand train', 'Reimbursed').click();
	await expect(row(page, 'Errand train')).toHaveCount(0);
	await page.reload();
	await expect(names).toHaveCount(1);
});

test('To-Do works without JavaScript', async ({ browser }) => {
	const page = await browser.newPage({ javaScriptEnabled: false });
	await signIn(page);
	await add(page, {
		amount: '6',
		date: '2027-04-20',
		description: 'Scriptless trip',
		category: 'Reimbursable',
		account: 'Northbank'
	});
	await view(page, 'To-Do').click();
	const errand = row(page, 'Scriptless trip');
	await errand.getByRole('checkbox', { name: 'Reimbursed' }).check();
	await errand.getByRole('button', { name: 'Update' }).click();
	await expect(errand).toHaveCount(0);
	await page.getByRole('button', { name: 'Undo' }).click();
	await expect(errand).toHaveCount(1);
	await page.close();
});

test('each device remembers the account used last', async ({ page, browser }) => {
	await signIn(page);
	await page.goto('/transactions/new');
	await expect(field(page, 'Account')).toHaveValue('');
	await add(page, {
		amount: '8',
		date: '2027-10-01',
		description: 'Remember the card',
		category: 'Food/Drink',
		account: 'Cashback'
	});
	await page.goto('/transactions/new');
	await expect(field(page, 'Account').locator('option:checked')).toHaveText('Cashback');

	// The same person on another device
	const other = await browser.newPage();
	await signIn(other);
	await other.goto('/transactions/new');
	await expect(field(other, 'Account')).toHaveValue('');
	await other.close();
});

test('a card payment goes to the card used last, not from it', async ({ page }) => {
	await signIn(page);
	const chosen = (label: string) => field(page, label).locator('option:checked');
	const category = field(page, 'Category');
	const shared = { amount: '9', date: '2027-10-02', category: 'Food/Drink' };
	await add(page, { ...shared, description: 'Card to pay off', account: 'Maple' });

	await page.goto('/transactions/new');
	await expect(chosen('Account')).toHaveText('Maple');
	await category.selectOption({ label: 'CC payments' });
	await expect(chosen('To account')).toHaveText('Maple');
	await expect(chosen('From account')).toHaveText('Choose…');
	// Changing your mind puts it back
	await category.selectOption({ label: 'Grocery' });
	await expect(chosen('Account')).toHaveText('Maple');
	// An account you chose yourself stays put
	await field(page, 'Account').selectOption({ label: 'Cashback' });
	await category.selectOption({ label: 'CC payments' });
	await expect(chosen('From account')).toHaveText('Cashback');

	await page.goto('/transactions/new');
	await fillIn(page, {
		amount: '9',
		date: '2027-10-03',
		description: 'Card paid off',
		category: 'CC payments',
		from: 'Northbank'
	});
	await save(page);
	await expect(row(page, 'Card paid off')).toContainText('Northbank → Maple');

	// Money is paid from a bank account, so one of those stays under From
	await page.goto('/transactions/new');
	await category.selectOption({ label: 'CC payments' });
	await expect(chosen('From account')).toHaveText('Northbank');
	await expect(chosen('To account')).toHaveText('Choose…');
});

test('a known description suggests its last category, but never replaces a choice', async ({
	page
}) => {
	await signIn(page);
	const shared = { amount: '30', date: '2027-10-05', account: 'Northbank' };
	await add(page, { ...shared, description: 'Suggest fuel', category: 'Car' });

	await page.goto('/transactions/new');
	const chosen = field(page, 'Category').locator('option:checked');
	await field(page, 'Description').fill('suggest fuel');
	await expect(chosen).toHaveText('Car');
	// Typing on makes it a different description
	await field(page, 'Description').fill('suggest fuel tank repair');
	await expect(chosen).toHaveText('Choose…');

	await field(page, 'Category').selectOption({ label: 'Travel' });
	await field(page, 'Description').fill('Suggest fuel');
	await expect(chosen).toHaveText('Travel');
});

test('descriptions used before are offered in a list under the field', async ({ page }) => {
	await signIn(page);
	const shared = { amount: '30', date: '2027-10-08', account: 'Northbank' };
	await add(page, { ...shared, description: 'Offered zebra', category: 'Travel' });
	await add(page, { ...shared, description: 'A zebra offered', category: 'Car' });

	await page.goto('/transactions/new');
	await page.waitForLoadState('networkidle');
	const input = field(page, 'Description');
	const list = page.getByRole('listbox', { name: 'Descriptions used before' });
	const offered = list.getByRole('option');
	await expect(list).toHaveCount(0);
	await input.tap();
	await expect(offered.filter({ hasText: 'Offered zebra' })).toHaveCount(1);

	// Those that start with the text come first
	await input.fill('offered');
	await expect(offered).toHaveText(['Offered zebra', 'A zebra offered']);
	await expect(list).not.toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
	const edges = async (locator: Locator) => {
		const box = (await locator.boundingBox())!;
		return { top: box.y, bottom: box.y + box.height };
	};
	const saveButton = page.getByRole('button', { name: 'Save' });
	await input.fill('');
	await expect(list).toBeVisible();
	expect((await edges(list)).bottom).toBeLessThanOrEqual((await edges(saveButton)).top);
	await checkOpenPage(page);

	await input.fill('offered');
	await offered.first().tap();
	await expect(input).toHaveValue('Offered zebra');
	await expect(input).toBeFocused();
	await expect(list).toHaveCount(0);
	await expect(field(page, 'Category').locator('option:checked')).toHaveText('Travel');

	// With a keyboard, Enter takes the marked one instead of saving
	await input.fill('offered');
	await input.press('ArrowDown');
	await input.press('ArrowDown');
	await expect(offered.nth(1)).toHaveAttribute('aria-selected', 'true');
	await input.press('Enter');
	await expect(input).toHaveValue('A zebra offered');
	await expect(page).toHaveURL(/\/transactions\/new$/);
	await expect(field(page, 'Category').locator('option:checked')).toHaveText('Car');

	await input.fill('offered');
	await input.press('Escape');
	await expect(list).toHaveCount(0);
	await expect(input).toHaveValue('offered');
	await input.press('ArrowDown');
	await expect(list).toBeVisible();
	await field(page, 'Amount').tap();
	await expect(list).toHaveCount(0);
});

test('everything entered while the page is still loading is kept', async ({ page }) => {
	await signIn(page);
	await add(page, {
		amount: '1',
		date: '2027-10-06',
		description: 'Slow start',
		category: 'Health',
		account: 'Northbank'
	});

	await delayScripts(page);
	await page.goto('/transactions/new', { waitUntil: 'commit' });
	await fillIn(page, {
		amount: '12.34',
		date: '2027-10-07',
		description: 'Typed early',
		category: 'Transfers',
		account: 'Voyager',
		notes: 'Early notes',
		moneyBack: true
	});
	// This appears once scripts run, which shows that the early choice was noticed
	await expect(field(page, 'To account')).toBeVisible();
	await expect(field(page, 'Amount')).toHaveValue('12.34');
	await expect(field(page, 'Date')).toHaveValue('2027-10-07');
	await expect(field(page, 'Description')).toHaveValue('Typed early');
	await expect(field(page, 'Category').locator('option:checked')).toHaveText('Transfers');
	await expect(field(page, 'From account').locator('option:checked')).toHaveText('Voyager');
	await expect(field(page, 'Notes (optional)')).toHaveValue('Early notes');
	await field(page, 'Category').selectOption({ label: 'Grocery' });
	await expect(page.getByRole('switch')).toBeChecked();

	// A description typed early still gets its suggestion
	await page.goto('/transactions/new', { waitUntil: 'commit' });
	await field(page, 'Description').fill('Slow start');
	await expect(field(page, 'Category').locator('option:checked')).toHaveText('Health');

	// And a filter chosen early is applied
	await page.goto('/transactions?view=search', { waitUntil: 'commit' });
	await filters(page).getByLabel('Month').selectOption({ label: 'October 2027' });
	await expect(row(page, 'Slow start')).toBeVisible();
	await expect(filters(page).getByLabel('Month')).toHaveValue('2027-10');
});

test('adding, editing and filtering work without JavaScript', async ({ browser }) => {
	const page = await browser.newPage({ javaScriptEnabled: false });
	await signIn(page);
	await page.goto('/transactions/new');
	await fillIn(page, {
		amount: '40',
		date: '2027-11-02',
		description: 'Without scripts',
		category: 'Transfers',
		account: 'Northbank'
	});
	await save(page);
	// Only now can the page know that it needs a second account
	await expect(page.getByText('Choose the account the money goes to.')).toBeVisible();
	await expect(field(page, 'Amount')).toHaveValue('40');
	await fillIn(page, { to: 'Maple' });
	await save(page);
	await expect(row(page, 'Without scripts')).toContainText('Northbank → Maple');

	await row(page, 'Without scripts').getByRole('link').click();
	await fillIn(page, { amount: 'forty' });
	await save(page);
	await expect(page.getByText('Enter an amount such as 12.50')).toBeVisible();
	await expect(field(page, 'Amount')).toHaveValue('forty');
	await fillIn(page, { amount: '41' });
	await save(page);
	await expect(row(page, 'Without scripts')).toContainText('$41');
	await page.close();
});

test('a lost connection keeps the form, and a double tap adds one row', async ({ page }) => {
	await signIn(page);
	await page.goto('/transactions/new');
	await fillIn(page, {
		amount: '9',
		date: '2027-11-20',
		description: 'Flaky network',
		category: 'Grocery',
		account: 'Northbank'
	});
	const post = (url: URL) => url.pathname === '/transactions/new';
	await page.route(post, (route) =>
		route.request().method() === 'POST' ? route.abort() : route.continue()
	);
	await save(page);
	await expect(page.getByRole('alert')).toContainText('may not have been saved');
	await expect(field(page, 'Description')).toHaveValue('Flaky network');
	await page.unroute(post);

	await page.getByRole('button', { name: 'Save' }).dblclick();
	await expect(page).toHaveURL(/\/transactions#t\d+$/);
	await expect(row(page, 'Flaky network')).toHaveCount(1);
	await page.reload();
	await expect(row(page, 'Flaky network')).toHaveCount(1);
});

test('moving between pages checks the session each time', async ({ page, context }) => {
	const nav = page.getByRole('navigation', { name: 'Main' });
	for (const [from, to] of [
		['Transactions', 'Month'],
		['Month', 'Add'],
		['Month', 'Transactions']
	]) {
		await signIn(page);
		// Signing in already leads to Month
		if (from !== 'Month') await nav.getByRole('link', { name: from }).click();
		await expect(nav.getByRole('link', { name: from })).toHaveAttribute('aria-current', 'page');
		await context.clearCookies();
		await nav.getByRole('link', { name: to }).click();
		await expect(page).toHaveURL('/login');
	}
});
