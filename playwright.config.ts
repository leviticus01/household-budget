import { defineConfig, devices } from '@playwright/test';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

// `npm run test:e2e` sets these to run one group beside the others. It has built the app already.
const group = process.env.E2E_GROUP;
const port = Number(process.env.E2E_PORT ?? 4173);
const baseURL = `http://localhost:${port}`;

// 14 hours ahead of UTC, so using the wrong time zone for "today" fails for most of the day
export const TIME_ZONE = 'Pacific/Kiritimati';

// Each run gets a new temporary database. Playwright also loads this file in its worker processes,
// which inherit the variable, so the server and the tests all use the same folder.
process.env.E2E_DATA_DIR ??= mkdtempSync(path.join(tmpdir(), 'budget-e2e-'));

const config = defineConfig({
	testDir: 'tests/e2e',
	forbidOnly: !!process.env.CI,
	// Tests share one database but not each other's data, so they can run side by side
	fullyParallel: true,
	// GitHub's computers have as few as 2 processors, where more browsers at once only slow each other
	// down, and the accessibility checks take about 10 times as long as on a Mac
	workers: process.env.CI ? 2 : 4,
	timeout: process.env.CI ? 90_000 : 30_000,
	use: { baseURL, trace: 'retain-on-failure' },
	projects: [
		{ name: 'create users', testMatch: 'users.setup.ts' },
		{
			name: 'phone',
			testIgnore: [
				'users.setup.ts',
				'settings.test.ts',
				'audits.test.ts',
				'expected.test.ts',
				'desktop.test.ts'
			],
			use: { ...devices['Pixel 7'] },
			dependencies: ['create users']
		},
		// These add accounts and categories, which other tests would see in their lists
		{
			name: 'settings',
			testMatch: 'settings.test.ts',
			use: { ...devices['Pixel 7'] },
			dependencies: ['phone']
		},
		// These enter a starting balance for the current month, which carries into the months that other
		// tests check, and need the list of accounts to stay the same
		{
			name: 'audits',
			testMatch: 'audits.test.ts',
			use: { ...devices['Pixel 7'] },
			dependencies: ['settings']
		},
		// These switch expected transactions on for the person that every test signs in as
		{
			name: 'expected',
			testMatch: 'expected.test.ts',
			use: { ...devices['Pixel 7'] },
			dependencies: ['audits']
		},
		// The layout for windows from 1024 px wide. Every other group uses a phone.
		{
			name: 'desktop',
			testMatch: 'desktop.test.ts',
			use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
			dependencies: ['expected']
		}
	],
	// Test the production build, served by the same Node server that is deployed
	webServer: {
		command: group ? 'node tests/e2e/start.ts' : 'npm run build && node tests/e2e/start.ts',
		url: `${baseURL}/healthz`,
		env: {
			HOST: '127.0.0.1',
			PORT: String(port),
			ORIGIN: baseURL,
			DATA_DIR: process.env.E2E_DATA_DIR,
			TZ: TIME_ZONE,
			SESSION_SECRET: 'only-for-end-to-end-tests-0123456789'
		}
	}
});

if (group) {
	if (!config.projects?.some(({ name }) => name === group)) {
		throw new Error(`There is no group of tests called ${group}`);
	}
	// With a database of its own, a group needs only the users, not the groups before it
	config.projects = config.projects
		.filter(({ name }) => name === 'create users' || name === group)
		.map((project) =>
			project.name === group ? { ...project, dependencies: ['create users'] } : project
		);
	config.outputDir = `test-results/${group}`;
}

export default config;
