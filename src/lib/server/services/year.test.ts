import { and, eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { YearSummary } from '../../domain/year.ts';
import { accounts, budgetOverrides, categories, transactions, users } from '../db/schema.ts';
import { useTestDatabase } from '../test-db.ts';
import { orderCategories } from './categories.ts';
import { getMonthSummary } from './month.ts';
import { getYearSummary } from './year.ts';

const context = useTestDatabase();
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

const year = (today: string, of = 2027) => getYearSummary(context.db, of, today, user);

const row = (summary: YearSummary, name: string) =>
	[...summary.expenses, ...summary.saving, ...summary.uncounted].find(
		(r) => r.category.name === name
	);

describe('getYearSummary', () => {
	// Worked through by hand. February 14 is half of February.
	it('matches a year worked out by hand from the seeded budget', () => {
		const grocery = category('Grocery');
		context.db
			.insert(budgetOverrides)
			.values({ year: 2027, month: 2, categoryId: grocery, amountCents: 500_00 })
			.run();
		add('2027-01-01', category('Salary', 'income'), 4_000_00);
		add('2027-01-15', category('Freelance', 'income'), 800_00);
		add('2027-01-02', category('Rent & Utilities'), 1_500_00);
		add('2027-01-03', category('Charity'), 480_00);
		add('2027-01-10', grocery, 420_00, 'Maple');
		add(
			'2027-01-20',
			category('Savings', 'saving'),
			400_00,
			'Northbank',
			'Northbank Investing: Savings'
		);
		add('2027-02-01', category('Salary', 'income'), 4_000_00);
		add('2027-02-10', grocery, 180_00, 'Maple');
		add('2027-02-20', grocery, 60_00, 'Maple');

		const summary = year('2027-02-14');
		expect(row(summary, 'Grocery')).toMatchObject({
			annualBudgetCents: 4_900_00, // 11 × 400 + 500
			spentToDateCents: 600_00, // 420 + 180, without the 60 dated after today
			percentUsedBp: 1224, // 600 ÷ 4,900
			averagePerElapsedMonthCents: 300_00, // 600 ÷ 2
			annualRemainingCents: 4_300_00
		});
		expect(row(summary, 'Grocery')?.months.slice(0, 3)).toEqual([
			{ plannedCents: 400_00, actualCents: 420_00, remainingCents: -20_00 },
			{ plannedCents: 500_00, actualCents: 240_00, remainingCents: 260_00 },
			{ plannedCents: 400_00, actualCents: 0, remainingCents: 400_00 }
		]);
		// 10% of 4,800, then of 4,000, then of the 5,000 planned for each of the other ten months
		expect(row(summary, 'Charity')?.annualBudgetCents).toBe(5_880_00);

		expect(summary.monthly[0]).toEqual({
			month: 1,
			plannedIncomeCents: 5_000_00,
			actualIncomeCents: 4_800_00,
			plannedExpensesCents: 4_980_00, // 4,500 of set amounts + 480 of charity
			actualExpensesCents: 2_800_00, // 1,500 + 480 + 420 + 400
			surplusCents: 2_000_00,
			reimbursableCents: 0
		});
		expect(summary.yearToDate).toEqual({
			income: {
				plannedCents: 7_500_00, // 5,000 + half of 5,000
				actualCents: 8_800_00,
				status: 'ahead',
				label: 'Ahead: $1,300 over planned income'
			},
			expenses: {
				plannedCents: 7_680_00, // 4,980 + half of 4,600 + 10% of 4,000, which isn't halved
				actualCents: 2_980_00,
				status: 'ahead',
				label: 'Ahead: $4,700 under planned spending'
			},
			surplusCents: 5_820_00, // 8,800 − 2,980
			reimbursableCents: 0
		});
	});

	it("uses only that year's transactions, budgets and overrides", () => {
		const grocery = category('Grocery');
		add('2026-12-31', grocery, 1);
		add('2027-01-01', grocery, 10);
		add('2027-12-31', grocery, 100);
		add('2028-01-01', grocery, 1_000);
		context.db
			.insert(budgetOverrides)
			.values({ year: 2028, month: 1, categoryId: grocery, amountCents: 5_00 })
			.run();
		expect(row(year('2030-01-01'), 'Grocery')).toMatchObject({
			spentToDateCents: 110,
			annualBudgetCents: 4_800_00
		});
		expect(row(year('2030-01-01', 2028), 'Grocery')).toMatchObject({
			spentToDateCents: 1_000,
			annualBudgetCents: 5_00
		});
	});

	it("keeps the categories in the person's own order", () => {
		const ids = ['Travel', 'Grocery', 'Car'].map((name) => category(name));
		const rest = year('2027-01-15')
			.expenses.map((r) => r.category.id)
			.filter((id) => !ids.includes(id));
		orderCategories(context.db, user, [...ids, ...rest]);
		expect(year('2027-01-15').expenses.map((r) => r.category.id)).toEqual([...ids, ...rest]);
	});

	it('agrees with the month page, archived categories and accounts included', () => {
		add('2027-01-05', category('Travel'), 80_00, 'Skyline');
		add('2027-03-06', category('Savings', 'saving'), 50_00, 'Northbank', 'Harbor HSA');
		add('2027-03-07', category('Savings', 'saving'), 20_00, 'Harbor HSA', 'Northbank');
		add('2027-03-08', category('Transfers', 'transfer'), 10_00, 'Northbank', 'Harbor HSA');
		context.db.update(categories).set({ active: false }).run();
		context.db.update(accounts).set({ active: false }).run();
		const today = '2027-04-15';
		const summary = year(today);
		expect(summary.expenses.map((r) => r.category.name)).toEqual(['Travel']);
		expect(summary.saving.map((r) => [r.category.name, r.spentToDateCents])).toEqual([
			['Savings', 30_00]
		]);
		expect(summary.uncounted.map((r) => r.category.name)).toEqual(['Transfers']);
		for (const { month, ...figures } of summary.monthly) {
			const page = getMonthSummary(context.db, { year: 2027, month }, today, user);
			expect(figures).toEqual({
				plannedIncomeCents: page.incomeTotals.plannedCents,
				actualIncomeCents: page.incomeTotals.actualCents,
				plannedExpensesCents: page.expenseTotals.plannedCents,
				actualExpensesCents: page.expenseTotals.actualCents,
				surplusCents: page.surplusCents,
				reimbursableCents: page.reimbursableCents
			});
		}
	});
});
