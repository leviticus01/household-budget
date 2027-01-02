import { AxeBuilder } from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

interface Entry {
	amount?: string;
	date?: string;
	description?: string;
	category?: string;
	account?: string;
	from?: string;
	to?: string;
	notes?: string;
	moneyBack?: boolean;
}

export const field = (page: Page, label: string) => page.getByLabel(label, { exact: true });

export async function fillIn(page: Page, entry: Entry) {
	const { amount, date, description, category, account, from, to, notes, moneyBack } = entry;
	if (amount) await field(page, 'Amount').fill(amount);
	if (date) await field(page, 'Date').fill(date);
	if (description) await field(page, 'Description').fill(description);
	if (category) await formField(page, 'Category').selectOption({ label: category });
	if (account) await formField(page, 'Account').selectOption({ label: account });
	if (from) await field(page, 'From account').selectOption({ label: from });
	if (to) await field(page, 'To account').selectOption({ label: to });
	if (notes || moneyBack !== undefined) await openMore(page);
	if (notes) await field(page, 'Notes (optional)').fill(notes);
	if (moneyBack !== undefined) await page.getByRole('switch').setChecked(moneyBack);
}

/** The transaction form's less used fields. */
export const more = (page: Page) => page.locator('form[method="POST"] details');
export async function openMore(page: Page) {
	if ((await more(page).getAttribute('open')) === null) {
		await more(page).locator('summary').click();
	}
}

/** A field of the transaction form, rather than the filter with the same label. */
export const formField = (page: Page, label: string) =>
	page.locator('form[method="POST"]').getByLabel(label, { exact: true });

export const filters = (page: Page) => page.getByRole('search');
export const row = (page: Page, description: string) =>
	page.getByRole('listitem').filter({ hasText: description });
export const save = (page: Page) => page.getByRole('button', { name: 'Save' }).click();
export const overflow = (page: Page) =>
	page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

export async function add(page: Page, entry: Entry) {
	await page.goto('/transactions/new');
	await fillIn(page, entry);
	await save(page);
	await expect(page).toHaveURL(/\/transactions(\?view=search&month=[\d-]+)?#t\d+$/);
	await expect(row(page, entry.description!)).toBeVisible();
}

/** Holds back scripts, as on a slow connection. */
export async function delayScripts(page: Page) {
	await page.route('**/*.js', async (route) => {
		await new Promise((resolve) => setTimeout(resolve, 1000));
		await route.continue();
	});
}

/** Starts rearranging cards. Until the page's scripts have started, tapping a card does nothing. */
export async function rearrange(page: Page) {
	await page.waitForLoadState('networkidle');
	await page.getByRole('link', { name: 'Rearrange' }).click();
	await expect(page.getByRole('link', { name: 'Done' })).toBeVisible();
}

/** Opens an address and checks it against WCAG 2.2 AA, as far as a program can, and for its width. */
export async function checkAccessibility(page: Page, address: string) {
	const response = await page.goto(address);
	expect.soft(response?.status(), address).toBe(200);
	await checkOpenPage(page, address);
}

/** The same for the page as it is now. */
export async function checkOpenPage(page: Page, address = page.url()) {
	const { violations } = await new AxeBuilder({ page })
		.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
		.analyze();
	const found = violations.flatMap(({ id, nodes }) =>
		nodes.map((node) => `${id}: ${node.html.slice(0, 160)} ${node.any[0]?.message ?? ''}`)
	);
	expect.soft(found, address).toEqual([]);
	expect.soft(await overflow(page), `${address} is too wide`).toBe(0);
}

/**
 * Makes the page act like the app on an iPhone's home screen, where files go through the share sheet.
 * `answers` are how each share ends: an error's name, or '' for success. Returns what was shared.
 */
export async function actAsIPhoneApp(page: Page, answers: string[]) {
	const shared: { name: string; text: string }[] = [];
	await page.exposeFunction('recordShare', (name: string, text: string) => {
		shared.push({ name, text });
		return answers[shared.length - 1] ?? '';
	});
	await page.addInitScript(() => {
		const record = (
			window as unknown as { recordShare: (name: string, text: string) => Promise<string> }
		).recordShare;
		Object.defineProperties(navigator, {
			standalone: { value: true },
			canShare: { value: () => true },
			share: {
				value: async ({ files }: { files: File[] }) => {
					const problem = await record(files[0].name, await files[0].text());
					if (problem) throw new DOMException('Refused by the test', problem);
				}
			}
		});
	});
	return shared;
}
