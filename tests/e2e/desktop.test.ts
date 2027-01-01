import { expect, test, type Page } from '@playwright/test';
import { checkAccessibility, overflow } from './helpers.ts';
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
	await expect(menu(page).getByRole('link', { name: 'Month' })).toHaveAttribute(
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
	await expect(menu(page).getByRole('link', { name: 'Month' })).toBeInViewport();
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

	await header.getByRole('link', { name: 'Add transaction' }).click();
	await expect(page).toHaveURL('/transactions/new');
});

test('the menu reopens a page where it was left, and then starts it again', async ({ page }) => {
	await signIn(page, max);
	await page.goto('/month?month=2035-03');
	await page.waitForLoadState('networkidle');
	await menu(page).getByRole('link', { name: 'Transactions', exact: true }).click();
	await expect(page).toHaveURL('/transactions');
	await menu(page).getByRole('link', { name: 'Month' }).click();
	await expect(page).toHaveURL('/month?month=2035-03');
	await menu(page).getByRole('link', { name: 'Month' }).click();
	await expect(page).toHaveURL('/month');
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

const SCREENS = [
	'/month?month=2039-05',
	'/month?month=2039-05&arrange=1',
	'/year?year=2039',
	'/transactions/new',
	'/transactions',
	'/transactions?view=search&month=2039-05',
	'/menu',
	'/menu/accounts?add=1',
	'/menu/categories?edit=1',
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
			});
		});
	}
}
