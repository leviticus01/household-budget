import { expect, test } from '@playwright/test';
import { alex, sam, signIn, submitLogin } from './users.ts';

const DAY = 24 * 60 * 60;

for (const user of [alex, sam]) {
	test(`${user.displayName} can sign in and out`, async ({ page }) => {
		await signIn(page, user);
		await expect(page).toHaveURL('/month');
		await expect(page.getByRole('banner')).toContainText(user.displayName);

		await page.getByRole('button', { name: 'Sign out' }).click();
		await expect(page).toHaveURL('/login');
		await page.goto('/');
		await expect(page).toHaveURL('/login');
	});
}

test('login works without JavaScript', async ({ browser }) => {
	const page = await browser.newPage({ javaScriptEnabled: false });
	await signIn(page);
	await page.close();
});

test('a username typed while the page is still loading is kept', async ({ page }) => {
	// Hold back any scripts. When they start late, they can reset fields that were already filled in.
	await page.route('**/*.js', async (route) => {
		await new Promise((resolve) => setTimeout(resolve, 500));
		await route.continue();
	});
	await page.goto('/login', { waitUntil: 'commit' });
	await page.getByLabel('Username').fill(alex.username);
	await page.waitForLoadState('networkidle');
	await expect(page.getByLabel('Username')).toHaveValue(alex.username);
});

test('the username ignores case', async ({ page }) => {
	await signIn(page, { ...alex, username: 'Alex' });
});

test('signed-out visitors only reach login, healthz and static assets', async ({ request }) => {
	for (const path of ['/', '/logout', '/no-such-page', '/__data.json', '/%6cogin/x']) {
		const response = await request.get(path, { maxRedirects: 0 });
		const body = await response.text();
		if (path.endsWith('__data.json')) {
			expect(JSON.parse(body), path).toMatchObject({ type: 'redirect', location: '/login' });
		} else {
			expect(response.status(), path).toBe(303);
			expect(response.headers().location, path).toBe('/login');
		}
	}
	for (const path of ['/login', '/healthz', '/robots.txt']) {
		expect((await request.get(path, { maxRedirects: 0 })).status(), path).toBe(200);
	}
});

test('a made-up session cookie is refused and removed', async ({ page, context, baseURL }) => {
	await context.addCookies([{ name: 'session', value: 'made-up', url: baseURL! }]);
	await page.goto('/');
	await expect(page).toHaveURL('/login');
	expect(await context.cookies()).toEqual([]);
});

test('the session cookie is protected and renewed by use', async ({ page, context }) => {
	await signIn(page);
	const [first] = await context.cookies();
	expect(first).toMatchObject({ name: 'session', httpOnly: true, sameSite: 'Lax', path: '/' });
	expect(first.expires - Date.now() / 1000).toBeGreaterThan(89.9 * DAY);

	await page.waitForTimeout(1100); // cookie expiry is in whole seconds
	await page.reload();
	const [second] = await context.cookies();
	expect(second.value).toBe(first.value);
	expect(second.expires).toBeGreaterThan(first.expires);
});

test('signing out ends the session on the server and only on that device', async ({
	page,
	context,
	browser
}) => {
	const other = await browser.newPage();
	await signIn(other);
	await signIn(page);
	const cookies = await context.cookies();

	await page.getByRole('button', { name: 'Sign out' }).click();
	await expect(page).toHaveURL('/login');
	await context.addCookies(cookies); // a stolen copy of the old cookie
	await page.goto('/');
	await expect(page).toHaveURL('/login');

	await other.reload();
	await expect(other.getByRole('button', { name: 'Sign out' })).toBeVisible();
	await other.close();
});

test('the Back button shows nothing after signing out', async ({ page }) => {
	await signIn(page);
	await page.getByRole('button', { name: 'Sign out' }).click();
	await expect(page).toHaveURL('/login');
	await page.goBack();
	await expect(page).toHaveURL('/login');
	await expect(page.getByLabel('Username')).toBeVisible();
});

test('signed-in visitors skip the login page', async ({ page }) => {
	await signIn(page);
	await page.goto('/login');
	await expect(page).toHaveURL('/month');
});

test('form posts from other sites are refused', async ({ request }) => {
	for (const path of ['/login', '/logout']) {
		const response = await request.post(path, {
			form: { username: alex.username, password: alex.password },
			headers: { origin: 'https://evil.example' }
		});
		expect(response.status(), path).toBe(403);
	}
});

test('5 failed sign-ins block that username, and nobody else', async ({ page }) => {
	const alert = page.getByRole('alert');
	for (let i = 0; i < 4; i++) {
		await submitLogin(page, 'locked-out', 'wrong password');
		await expect(alert).toHaveText('Wrong username or password.');
	}
	await submitLogin(page, 'locked-out', 'wrong password');
	await expect(alert).toHaveText('Too many failed sign-ins. Try again in 15 minutes.');
	await expect(page.getByLabel('Username')).toHaveValue('locked-out');

	await signIn(page, sam);
});

test('a forwarded address header cannot get around the limit', async ({ request, baseURL }) => {
	const attempt = (address: string) =>
		request.post('/login', {
			form: { username: 'spoofer', password: 'wrong password' },
			headers: { origin: baseURL!, accept: 'application/json', 'x-forwarded-for': address }
		});
	for (let i = 1; i <= 5; i++) await attempt(`10.0.0.${i}`);
	expect((await attempt('10.0.0.6')).status()).toBe(429);
});

test('the home screen app can be installed without signing in', async ({ page, request }) => {
	await page.goto('/login');
	const manifestLink = page.locator('link[rel="manifest"]');
	const response = await request.get((await manifestLink.getAttribute('href'))!, {
		maxRedirects: 0
	});
	expect(response.status()).toBe(200);
	expect(response.headers()['content-type']).toContain('application/manifest+json');
	const manifest = (await response.json()) as { name: string; icons: { src: string }[] };
	expect(manifest.name).toBe('Budget');

	const icons = [
		...manifest.icons.map(({ src }) => src),
		(await page.locator('link[rel="apple-touch-icon"]').getAttribute('href'))!,
		(await page.locator('link[rel="icon"]').getAttribute('href'))!
	];
	expect(icons).toHaveLength(5);
	for (const icon of icons) {
		const image = await request.get(icon, { maxRedirects: 0 });
		expect(image.status()).toBe(200);
		expect(image.headers()['content-type']).toContain('image/');
	}
});
