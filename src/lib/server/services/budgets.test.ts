import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { accounts, budgets, transactions, users } from '../db/schema.ts';
import { useTestDatabase } from '../test-db.ts';
import {
	copyBudgets,
	listBudgets,
	listBudgetsToCopy,
	listBudgetYears,
	removeMonthBudget,
	saveBudget,
	saveMonthBudget,
	type PlanInput
} from './budgets.ts';
import { listCategories, setCategoryActive } from './categories.ts';
import { getMonthSummary } from './month.ts';

const context = useTestDatabase();
let user: number;

beforeEach(() => {
	user = context.db
		.insert(users)
		.values({ username: 'alex', displayName: 'Alex', passwordHash: 'unused' })
		.returning({ id: users.id })
		.get().id;
});

const id = (name: string) => listCategories(context.db).find((c) => c.name === name)!.id;
const amount = (name: string, size: number | null, year = 2027): PlanInput => ({
	categoryId: id(name),
	year,
	rule: 'fixed',
	size
});
const percent = (name: string, size: number | null, year = 2027): PlanInput => ({
	...amount(name, size, year),
	rule: 'percent_of_income'
});
const save = (input: PlanInput, fromMonth = 1) => saveBudget(context.db, input, fromMonth);
const saveMonth = (input: PlanInput, month: number) => saveMonthBudget(context.db, input, month);
const row = (name: string, year = 2027) =>
	listBudgets(context.db, user, year).find((r) => r.category.name === name);

/** What the month page plans for a category in each month, long after the year ended. */
const planned = (name: string, year = 2027) =>
	Array.from({ length: 12 }, (_, i) => {
		const summary = getMonthSummary(context.db, { year, month: i + 1 }, '2040-01-01', user);
		const rows = [...summary.expenses, ...summary.saving, ...summary.income];
		return rows.find((r) => r.category.name === name)?.plannedCents;
	});

function pay(date: string, amountCents: number) {
	context.db
		.insert(transactions)
		.values({
			date,
			amountCents,
			description: 'Pay',
			categoryId: id('Salary'),
			accountId: context.db.select().from(accounts).get()!.id,
			createdBy: user
		})
		.run();
}

describe('saveBudget', () => {
	it('changes the whole year', () => {
		expect(save(amount('Grocery', 450_00))).toMatchObject({
			ok: true,
			name: 'Grocery',
			plan: { amountCents: 450_00, percentBp: null },
			monthsUnchanged: []
		});
		expect(planned('Grocery')).toEqual(Array(12).fill(450_00));
		expect(row('Grocery')?.months).toEqual([]);
	});

	it('adds a budget where there was none', () => {
		save(amount('Grocery', 450_00, 2030));
		expect(planned('Grocery', 2030)).toEqual(Array(12).fill(450_00));
		expect(planned('Grocery')).toEqual(Array(12).fill(400_00));
	});

	it('changes from a month on, keeping the months before it as they were', () => {
		saveMonth(amount('Grocery', 700_00), 2);
		saveMonth(amount('Grocery', 800_00), 12);
		expect(save(amount('Grocery', 450_00), 4)).toMatchObject({ monthsUnchanged: [12] });
		expect(planned('Grocery')).toEqual([
			400_00,
			700_00,
			400_00,
			...Array<number>(8).fill(450_00),
			800_00
		]);
	});

	it('changes from a month on twice, keeping both earlier stretches', () => {
		save(amount('Grocery', 450_00), 3);
		save(amount('Grocery', 500_00), 5);
		expect(planned('Grocery').slice(0, 6)).toEqual([
			400_00, 400_00, 450_00, 450_00, 500_00, 500_00
		]);
	});

	it('plans nothing before the month a new budget starts', () => {
		save(amount('Grocery', 450_00, 2030), 3);
		expect(planned('Grocery', 2030).slice(0, 4)).toEqual([0, 0, 450_00, 450_00]);
	});

	it('leaves earlier months following income after a percent changes', () => {
		pay('2027-01-05', 1_000_00);
		pay('2027-02-05', 1_000_00);
		save(percent('Charity', 1200), 2);
		expect(planned('Charity').slice(0, 2)).toEqual([100_00, 120_00]);
		// A paycheck corrected later still changes January's plan
		pay('2027-01-20', 500_00);
		expect(planned('Charity').slice(0, 2)).toEqual([150_00, 120_00]);
	});

	it('switches between a percent and a set amount', () => {
		save(amount('Charity', 300_00), 2);
		expect(row('Charity')).toMatchObject({
			budget: { rule: 'fixed', amountCents: 300_00, percentBp: null },
			months: [{ month: 1, amountCents: null, percentBp: 1000 }]
		});
		save(percent('Charity', 1000));
		expect(row('Charity')?.budget).toMatchObject({ rule: 'percent_of_income', amountCents: null });
	});

	it('gives no month its own budget when nothing changes', () => {
		save(amount('Grocery', 400_00), 6);
		expect(row('Grocery')?.months).toEqual([]);
	});

	it.each([null, -1, 0.5, 10_000_000_01])('refuses an amount of %s', (size) => {
		expect(save(amount('Grocery', size))).toHaveProperty('errors.size');
		expect(row('Grocery')?.budget?.amountCents).toBe(400_00);
	});

	it.each([null, -1, 0.5, 10_001])('refuses a percentage of %s basis points', (size) => {
		expect(save(percent('Charity', size))).toHaveProperty('errors.size');
	});

	it('refuses a percentage for income', () => {
		expect(save(percent('Salary', 1000))).toHaveProperty('errors.rule');
		expect(saveMonth(percent('Salary', 1000), 1)).toHaveProperty('errors.rule');
		expect(save(percent('Savings', 1000))).toMatchObject({ ok: true });
	});

	it('refuses categories that never count, unknown ones, rules and months', () => {
		expect(save(amount('Reimbursable', 1))).toHaveProperty('errors.categoryId');
		expect(save({ ...amount('Car', 1), categoryId: 9999 })).toHaveProperty('errors.categoryId');
		expect(save({ ...amount('Car', 1), categoryId: null })).toHaveProperty('errors.categoryId');
		expect(save({ ...amount('Car', 1), rule: 'other' })).toHaveProperty('errors.rule');
		for (const month of [0, 13, 1.5]) {
			expect(save(amount('Car', 1), month)).toHaveProperty('errors.month');
			expect(saveMonth(amount('Car', 1), month)).toHaveProperty('errors.month');
		}
		expect(save(amount('Car', 1, 1999))).toHaveProperty('errors.month');
	});
});

describe('monthly budgets', () => {
	it('replaces one month, and can be changed and removed', () => {
		saveMonth(amount('Grocery', 700_00), 2);
		saveMonth(percent('Grocery', 500), 2);
		expect(row('Grocery')?.months).toMatchObject([{ month: 2, amountCents: null, percentBp: 500 }]);
		expect(planned('Grocery').slice(0, 3)).toEqual([400_00, 0, 400_00]);
		const february = { year: 2027, month: 2 };
		expect(removeMonthBudget(context.db, id('Grocery'), february)).toEqual({
			amountCents: null,
			percentBp: 500
		});
		expect(planned('Grocery')[1]).toBe(400_00);
		expect(removeMonthBudget(context.db, id('Grocery'), february)).toBeNull();
	});
});

describe('listBudgets', () => {
	it('leaves out categories that never count, and archived ones without a budget', () => {
		setCategoryActive(context.db, id('Car'), false);
		expect(row('Car')).toBeDefined();
		expect(row('Car', 2030)).toBeUndefined();
		expect(row('Transfers')).toBeUndefined();
		expect(row('Grocery', 2030)).toMatchObject({ budget: null, months: [] });
	});
});

describe('copyBudgets', () => {
	it('copies rules and planned income, but not monthly budgets', () => {
		saveMonth(amount('Grocery', 700_00), 2);
		expect(copyBudgets(context.db, 2028)).toBe(16);
		expect(listBudgetYears(context.db)).toEqual([2027, 2028]);
		expect(row('Charity', 2028)?.budget).toMatchObject({ percentBp: 1000 });
		expect(row('Salary', 2028)?.budget).toMatchObject({ amountCents: 4_000_00 });
		expect(row('Grocery', 2028)).toMatchObject({ budget: { amountCents: 400_00 }, months: [] });
	});

	it('never replaces a budget, and skips archived categories', () => {
		save(amount('Grocery', 1_00, 2028));
		setCategoryActive(context.db, id('Car'), false);
		expect(copyBudgets(context.db, 2028)).toBe(14);
		expect(row('Grocery', 2028)?.budget?.amountCents).toBe(1_00);
		expect(row('Car', 2028)).toBeUndefined();
		expect(listBudgetsToCopy(context.db, 2028)).toEqual([]);
		expect(copyBudgets(context.db, 2028)).toBe(0);
	});

	it('does nothing without a year before to copy, or outside the calendar', () => {
		expect(copyBudgets(context.db, 2035)).toBe(0);
		expect(copyBudgets(context.db, 10_000)).toBe(0);
		expect(context.db.select().from(budgets).where(eq(budgets.year, 2035)).all()).toEqual([]);
	});
});
