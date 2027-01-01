import { expect, type Page } from '@playwright/test';

export const alex = { username: 'alex', displayName: 'Alex', password: 'alex-test-password' };
export const sam = { username: 'sam', displayName: 'Sam', password: 'sam-test-password' };

/** Changes how the month page looks, which would hide what other tests look for. */
export const kim = { username: 'kim', displayName: 'Kim', password: 'kim-test-password' };
/** Changes their theme, home screen and what Display shows. */
export const lee = { username: 'lee', displayName: 'Lee', password: 'lee-test-password' };
/** Makes the year their home screen, with charts, additional stats and Rearrange hidden, then chooses which year cards start open. */
export const robin = { username: 'robin', displayName: 'Robin', password: 'robin-test-password' };
/** Leaves Reimbursable out of the surplus, and rearranges the year. */
export const drew = { username: 'drew', displayName: 'Drew', password: 'drew-test-password' };
/** Shows expenses in each of the ways. */
export const jo = { username: 'jo', displayName: 'Jo', password: 'jo-test-password' };
/** Changes their password. */
export const pat = { username: 'pat', displayName: 'Pat', password: 'pat-test-password' };

/** Uses the desktop layout. */
export const max = { username: 'max', displayName: 'Max', password: 'max-test-password' };

export async function submitLogin(page: Page, username: string, password: string) {
	await page.goto('/login');
	await page.getByLabel('Username').fill(username);
	await page.getByLabel('Password').fill(password);
	await page.getByRole('button', { name: 'Sign in' }).click();
}

export async function signIn(page: Page, user = alex) {
	await submitLogin(page, user.username, user.password);
	await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
}
