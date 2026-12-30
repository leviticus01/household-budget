import { test } from '@playwright/test';
import { add, checkAccessibility } from './helpers.ts';
import { signIn } from './users.ts';

// Checks every screen against WCAG 2.2 AA, as far as a program can, in light and dark. It also
// checks that nothing is wider than a small phone.

const SCREENS = [
	'/month?month=2039-05',
	'/month?month=2039-05&start=1',
	'/month?month=2039-05&arrange=1',
	'/year?year=2039',
	'/year?year=2039&arrange=1',
	'/transactions/new',
	'/transactions',
	'/transactions?view=todo',
	'/transactions?view=search&month=2039-05',
	'/transactions?view=search&min=x',
	'/settings',
	'/settings/accounts',
	'/settings/accounts?add=1',
	'/settings/accounts?edit=1',
	'/settings/categories',
	'/settings/categories?add=1',
	'/settings/categories?edit=1',
	'/settings/budgets?year=2027',
	'/settings/budgets?year=2027&edit=1',
	'/settings/audits',
	'/settings/audits/new',
	'/settings/expected',
	'/settings/expected?add=1',
	'/settings/display',
	'/settings/password',
	'/settings/whats-new'
];

for (const colorScheme of ['light', 'dark'] as const) {
	test.describe(colorScheme, () => {
		test.use({ colorScheme, viewport: { width: 320, height: 640 } });

		test('signing in is accessible', async ({ page }) => {
			await checkAccessibility(page, '/login');
		});

		// In parts, so that they can run side by side
		for (const part of [0, 1, 2]) {
			test(`every screen is accessible, part ${part + 1}`, async ({ page }) => {
				await signIn(page);
				for (const address of SCREENS.filter((_, i) => i % 3 === part))
					await checkAccessibility(page, address);
			});
		}
	});
}

test('screens with transactions are accessible', async ({ page }) => {
	await signIn(page);
	await add(page, {
		amount: '45',
		date: '2039-05-04',
		description: 'Accessible lunch',
		category: 'Food/Drink',
		account: 'Maple',
		notes: 'With a note'
	});
	await add(page, {
		amount: '900',
		date: '2039-05-05',
		description: 'Accessible pay',
		category: 'Salary',
		account: 'Northbank'
	});
	for (const colorScheme of ['light', 'dark'] as const) {
		await page.emulateMedia({ colorScheme });
		await checkAccessibility(page, '/month?month=2039-05');
		await checkAccessibility(page, '/year?year=2039');
		await checkAccessibility(page, '/transactions?view=search&month=2039-05');
		const edit = await page
			.getByRole('listitem')
			.filter({ hasText: 'Accessible lunch' })
			.getByRole('link')
			.getAttribute('href');
		await checkAccessibility(page, edit!);
	}
});
