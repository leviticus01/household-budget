import { and, eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { MonthSummary } from '../../domain/month.ts';
import {
	accounts,
	budgetOverrides,
	categories,
	runningTotalStarts,
	transactions,
	users
} from '../db/schema.ts';
import { useTestDatabase } from '../test-db.ts';
import { orderCategories } from './categories.ts';
import { getMonthSummary, listYearsInUse } from './month.ts';

const context = useTestDatabase();
const JANUARY = { year: 2027, month: 1 };
const TODAY = '2027-01-15';
let user: number;

beforeEach(() => {
	user = context.db
		.insert(users)
		.values({ username: 'alex', displayName: 'Alex', passwordHash: 'unused' })
		.returning({ id: users.id })
		.get().id;
});

const account = (name: string) =>
	context.db.select().from(accounts).where(eq(accounts.name, name)).get()!.id;

const category = (name: string, kind: typeof categories.$inferSelect.kind = 'expense') =>
	context.db
		.select()
		.from(categories)
		.where(and(eq(categories.name, name), eq(categories.kind, kind)))
		.get()!.id;

function add(
	date: string,
	categoryId: number,
	amountCents: number,
	from = 'Northbank',
	to?: string
) {
	context.db
		.insert(transactions)
		.values({
			date,
			categoryId,
			amountCents,
			description: 'Test',
			accountId: account(from),
			toAccountId: to ? account(to) : null,
			createdBy: user
		})
		.run();
}

const january = (today = TODAY) => getMonthSummary(context.db, JANUARY, today, user);

const row = (summary: MonthSummary, name: string) =>
	[...summary.expenses, ...summary.saving, ...summary.uncounted].find(
		(r) => r.category.name === name
	);

describe('getMonthSummary', () => {
	it('starts with the seeded budget and nothing spent', () => {
		const summary = january();
		expect(summary.expenses).toHaveLength(11);
		expect(summary.saving.map((r) => r.category.name)).toEqual(['Savings', 'Investments']);
		// Charity follows income received, which is still $0
		expect(summary.expenseTotals.plannedCents).toBe(4_500_00);
		expect(summary.incomeTotals.plannedCents).toBe(5_000_00);
		expect(summary.surplusCents).toBe(0);
	});

	it("keeps the categories in the person's own order", () => {
		const ids = ['Misc', 'Salary', 'Freelance'].map((name) => category(name, 'income'));
		orderCategories(context.db, user, ids);
		expect(january().income.map((r) => r.category.id)).toEqual(ids);
	});

	it('uses only the transactions of that month', () => {
		const grocery = category('Grocery');
		add('2026-12-31', grocery, 1);
		add('2027-01-01', grocery, 10);
		add('2027-01-31', grocery, 100, 'Maple');
		add('2027-02-01', grocery, 1_000);
		expect(row(january(), 'Grocery')?.actualCents).toBe(110);
	});

	it('subtracts savings that came back from an external account', () => {
		const savings = category('Savings', 'saving');
		add('2027-01-05', savings, 500_00, 'Northbank', 'Northbank Investing: Savings');
		add('2027-01-20', savings, 200_00, 'Northbank Investing: Savings', 'Northbank');
		const summary = january();
		expect(row(summary, 'Savings')?.actualCents).toBe(300_00);
		expect(summary.expenseTotals.actualCents).toBe(300_00);
		expect(summary.incomeTotals.actualCents).toBe(0);
	});

	it("uses that month's overrides and that year's budgets", () => {
		const categoryId = category('Grocery');
		context.db
			.insert(budgetOverrides)
			.values({ year: 2027, month: 1, categoryId, amountCents: 450_00 })
			.run();
		expect(row(january(), 'Grocery')?.plannedCents).toBe(450_00);
		const planned = (year: number, month: number) =>
			row(getMonthSummary(context.db, { year, month }, TODAY, user), 'Grocery')?.plannedCents;
		expect(planned(2027, 2)).toBe(400_00);
		expect(planned(2028, 1)).toBe(0);
	});

	it('plans the charity from planned income only while the month is in the future', () => {
		add('2027-01-10', category('Salary', 'income'), 1_000_00);
		expect(row(january('2026-12-31'), 'Charity')?.plannedCents).toBe(500_00);
		expect(row(january(), 'Charity')?.plannedCents).toBe(100_00);
	});

	it('still counts transactions in archived categories and accounts', () => {
		add('2027-01-05', category('Travel'), 80_00, 'Skyline');
		add('2027-01-06', category('Savings', 'saving'), 50_00, 'Northbank', 'Harbor HSA');
		context.db.update(categories).set({ active: false }).run();
		context.db.update(accounts).set({ active: false }).run();
		const summary = january();
		expect(summary.expenses.map((r) => r.category.name)).toEqual(['Travel']);
		expect(summary.expenseTotals.actualCents).toBe(130_00);
	});
});

it('lists the years that have anything in them', () => {
	expect(listYearsInUse(context.db)).toEqual([2027]);
	add('2029-01-05', category('Travel'), 80_00);
	context.db
		.insert(runningTotalStarts)
		.values({ year: 2026, month: 12, balanceCents: 0, updatedBy: user })
		.run();
	expect(listYearsInUse(context.db)).toEqual([2026, 2027, 2029]);
});
