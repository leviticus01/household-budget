// Makes the README's pictures, with invented data for this year: npm run screenshots
// Build the app first. It uses a temporary database and its own port.
import { chromium, devices, type BrowserContextOptions } from '@playwright/test';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createUser } from '../src/lib/server/auth/users.ts';
import {
	accounts,
	categories,
	runningTotalStarts,
	transactions
} from '../src/lib/server/db/schema.ts';
import { STARTER_SET, type StarterSet } from '../src/lib/server/db/seed.ts';
import { setUpDatabase } from '../src/lib/server/db/setup.ts';

const YEAR = new Date().getFullYear();
// A finished year, seen from its December 20, whatever today is
const TODAY = new Date(YEAR, 11, 20, 12);
const PORT = 4190;
const ADDRESS = `http://localhost:${PORT}`;
const casey = { username: 'casey', displayName: 'Casey', password: 'only-for-screenshots' };

/** Dollars a month, or a percent of income. */
const BUDGETS: Record<string, number | string> = {
	'Housing & Utilities': 1850,
	Groceries: 600,
	Transportation: 280,
	Health: 120,
	Insurance: 210,
	Household: 150,
	'Eating out': 250,
	Entertainment: 100,
	Travel: 250,
	'Gifts & Donations': '3%',
	'Other expenses': 100,
	Paycheck: 5200,
	'Other income': 150,
	Savings: 500,
	Investments: 400
};

/** Day, description, category and dollars, each month. The dollars vary a little from month to month. */
const MONTHLY: [number, string, string, number, string?, string?][] = [
	[1, 'Rent', 'Housing & Utilities', 1650],
	[1, 'Paycheck', 'Paycheck', 2600],
	[15, 'Paycheck', 'Paycheck', 2600],
	[3, 'Farmers market', 'Groceries', 64, 'Credit card'],
	[6, 'Electric bill', 'Housing & Utilities', 118],
	[7, 'Grocery run', 'Groceries', 142, 'Credit card'],
	[8, 'Car insurance', 'Insurance', 205],
	[9, 'Gas', 'Transportation', 46, 'Credit card'],
	[11, 'Taco night', 'Eating out', 58, 'Credit card'],
	[12, 'Pharmacy', 'Health', 34, 'Credit card'],
	[13, 'Bus pass', 'Transportation', 90],
	[14, 'Grocery run', 'Groceries', 156, 'Credit card'],
	[16, 'To savings', 'Savings', 500, 'Checking', 'Savings account'],
	[16, 'Index fund', 'Investments', 400, 'Checking', 'Investment account'],
	[17, 'Movie tickets', 'Entertainment', 36, 'Credit card'],
	[18, 'Food bank', 'Gifts & Donations', 120],
	[18, 'Light bulbs and soap', 'Household', 47, 'Credit card'],
	[19, 'Grocery run', 'Groceries', 131, 'Credit card'],
	[20, 'Pizza', 'Eating out', 41, 'Credit card'],
	[20, 'Pay the card', 'Card payments', 780, 'Checking', 'Credit card'],
	[24, 'Hardware store', 'Household', 62, 'Credit card'],
	[26, 'Dinner with friends', 'Eating out', 96, 'Credit card']
];
const ONCE: [number, number, string, string, number][] = [
	[3, 9, 'Tax refund', 'Other income', 1240],
	[4, 18, 'Dentist', 'Health', 260],
	[7, 12, 'Cabin by the lake', 'Travel', 1480],
	[9, 5, 'New tires', 'Transportation', 540],
	[10, 21, 'Sold the old couch', 'Other income', 180],
	[12, 10, 'Presents', 'Gifts & Donations', 210]
];

const folder = mkdtempSync(path.join(tmpdir(), 'budget-screenshots-'));
const starter: StarterSet = {
	...STARTER_SET,
	budgetYear: YEAR,
	categories: STARTER_SET.categories.map((category) => {
		const budget = BUDGETS[category.name];
		if (budget === undefined) return category;
		return {
			...category,
			budget:
				typeof budget === 'number'
					? { amountCents: budget * 100 }
					: { percentBp: parseInt(budget) * 100 }
		};
	})
};

const db = setUpDatabase(path.join(folder, 'budget.db'), starter);
await createUser(db, casey);
const accountId = new Map(
	db
		.select()
		.from(accounts)
		.all()
		.map((a) => [a.name, a.id])
);
const categoryId = new Map(
	db
		.select()
		.from(categories)
		.all()
		.map((c) => [c.name, c.id])
);
const add = (
	month: number,
	day: number,
	description: string,
	category: string,
	cents: number,
	from = 'Checking',
	to?: string
) =>
	db
		.insert(transactions)
		.values({
			date: `${YEAR}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
			amountCents: cents,
			description,
			categoryId: categoryId.get(category)!,
			accountId: accountId.get(from)!,
			toAccountId: to ? accountId.get(to)! : null,
			createdBy: 1
		})
		.run();
for (let month = 1; month <= 12; month++) {
	for (const [i, [day, description, category, dollars, from, to]] of MONTHLY.entries()) {
		if (month === 12 && day > 20) continue;
		// Round amounts stay the same. The others move by up to 15%, always in the same way.
		const varies = from === 'Credit card' || description === 'Electric bill';
		const cents = varies
			? Math.round(dollars * 100 * (0.85 + ((month * 37 + i * 53) % 31) / 100))
			: dollars * 100;
		add(month, day, description, category, cents, from, to);
	}
}
for (const [month, day, description, category, dollars] of ONCE) {
	add(month, day, description, category, dollars * 100);
}
db.insert(runningTotalStarts)
	.values({ year: YEAR, month: 1, balanceCents: 3_150_00, updatedBy: 1 })
	.run();
db.$client.close();

// The app takes "today" from the clock, so its own is set to the date above
const clock = `const D = Date, shift = ${TODAY.getTime()} - D.now();
globalThis.Date = class extends D {
	constructor(...a) { if (a.length) super(...a); else super(D.now() + shift); }
	static now() { return D.now() + shift; }
};`;
const app = spawn(
	process.execPath,
	['--import', `data:text/javascript,${encodeURIComponent(clock)}`, 'build'],
	{
		stdio: 'inherit',
		env: {
			...process.env,
			DATA_DIR: folder,
			HOST: '127.0.0.1',
			PORT: String(PORT),
			ORIGIN: ADDRESS,
			TZ: Intl.DateTimeFormat().resolvedOptions().timeZone,
			SESSION_SECRET: 'only-for-screenshots-0123456789-0123456789'
		}
	}
);
const browser = await chromium.launch();
try {
	for (let i = 0; i < 50; i++) {
		if (
			await fetch(`${ADDRESS}/healthz`).then(
				(r) => r.ok,
				() => false
			)
		)
			break;
		await new Promise((resolve) => setTimeout(resolve, 200));
	}
	const take = async (options: BrowserContextOptions, names: string[]) => {
		const context = await browser.newContext({
			...options,
			deviceScaleFactor: 2,
			colorScheme: 'light'
		});
		const page = await context.newPage();
		await page.clock.setFixedTime(TODAY);
		await page.goto(`${ADDRESS}/login`);
		await page.getByLabel('Username').fill(casey.username);
		await page.getByLabel('Password').fill(casey.password);
		await page.getByRole('button', { name: 'Sign in' }).click();
		await page.getByRole('button', { name: 'Sign out' }).waitFor();
		for (const name of names) {
			await page.goto(`${ADDRESS}/${name}`, { waitUntil: 'networkidle' });
			await page.screenshot({ path: `docs/images/${name}.png` });
		}
	};
	await take({ ...devices['Pixel 7'], viewport: { width: 390, height: 800 } }, [
		'month',
		'transactions',
		'year'
	]);
	await take({ viewport: { width: 1440, height: 900 } }, ['overview']);
} finally {
	await browser.close();
	app.kill();
	rmSync(folder, { recursive: true, force: true });
}
