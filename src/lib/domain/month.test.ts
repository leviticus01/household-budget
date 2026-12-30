import { describe, expect, it } from 'vitest';
import {
	formatPercentage,
	formatSpending,
	formatSpendingDetail,
	percentageOf,
	progressPercent,
	spendingSlices,
	summarizeMonth,
	surplusOf,
	type BudgetData,
	type MonthSummary
} from './month.ts';
import {
	archive,
	CARD,
	CARD_PAYMENTS,
	CATEGORIES,
	CHECKING,
	entry,
	fixed,
	FOOD,
	household,
	INVESTMENTS_IN,
	INVESTMENTS_OUT,
	IRA,
	PAY,
	percent,
	REIMBURSABLE,
	RENT,
	RETIREMENT,
	CHARITY
} from './test-data.ts';
import type { Category } from './types.ts';

const JANUARY = { year: 2027, month: 1 };
const FEBRUARY = { year: 2027, month: 2 };
const TODAY = '2027-01-15';

const january = (changes: Partial<BudgetData> = {}, today = TODAY) =>
	summarizeMonth(household(changes), JANUARY, today);

function row(summary: MonthSummary, category: Category) {
	const rows = [...summary.expenses, ...summary.income, ...summary.uncounted];
	const found = rows.find((r) => r.category.id === category.id);
	if (!found) throw new Error(`${category.name} is not shown`);
	return found;
}

describe('actual', () => {
	it('adds the category across all accounts', () => {
		const summary = january({
			transactions: [
				entry('2027-01-03', FOOD, 40_00, CHECKING),
				entry('2027-01-09', FOOD, 25_50, CARD)
			]
		});
		expect(row(summary, FOOD).actualCents).toBe(65_50);
	});

	it('includes the first and last day, and no other month or year', () => {
		const summary = january({
			transactions: [
				entry('2026-12-31', FOOD, 1),
				entry('2027-01-01', FOOD, 10),
				entry('2027-01-31', FOOD, 100),
				entry('2027-02-01', FOOD, 1_000),
				entry('2028-01-15', FOOD, 10_000)
			]
		});
		expect(row(summary, FOOD).actualCents).toBe(110);
	});

	it('takes money back off, even below zero', () => {
		const purchase = entry('2027-01-03', FOOD, 40_00);
		const refund = entry('2027-01-10', FOOD, -55_00);
		expect(row(january({ transactions: [purchase, refund] }), FOOD).actualCents).toBe(-15_00);
	});

	it('counts transactions dated after today right away', () => {
		const summary = january({ transactions: [entry('2027-01-30', FOOD, 40_00)] });
		expect(row(summary, FOOD).actualCents).toBe(40_00);
	});

	it('refuses to leave out a transaction whose category is missing', () => {
		const transactions = [{ ...entry('2027-01-03', FOOD, 1), categoryId: 99 }];
		expect(() => january({ transactions })).toThrow(/Unknown category 99/);
	});
});

describe('planned', () => {
	const paid = (amountCents: number) => [entry('2027-01-01', PAY, amountCents)];

	it('uses the fixed amount', () => {
		expect(row(january(), RENT).plannedCents).toBe(1_000_00);
	});

	it('is $0 without a budget, including one for another year', () => {
		const summary = january({ budgets: [fixed(RENT, 1_000_00, 2028)] });
		expect(row(summary, RENT).plannedCents).toBe(0);
		expect(row(summary, FOOD).plannedCents).toBe(0);
	});

	it('uses a percentage of actual income, to the nearest cent', () => {
		expect(row(january({ transactions: paid(1_234_54) }), CHARITY).plannedCents).toBe(123_45);
		expect(row(january({ transactions: paid(1_234_55) }), CHARITY).plannedCents).toBe(123_46);
	});

	it('is $0 for a percentage before any income arrives this month', () => {
		expect(row(january(), CHARITY).plannedCents).toBe(0);
	});

	it('includes every counted income category, and income dated later this month', () => {
		const transactions = [...paid(1_000_00), entry('2027-01-31', INVESTMENTS_IN, 500_00)];
		expect(row(january({ transactions }), CHARITY).plannedCents).toBe(150_00);
	});

	it('leaves repayments and transfers out of income', () => {
		const transactions = [
			...paid(1_000_00),
			entry('2027-01-05', REIMBURSABLE, -200_00),
			entry('2027-01-06', CARD_PAYMENTS, 300_00, CHECKING, CARD)
		];
		expect(row(january({ transactions }), CHARITY).plannedCents).toBe(100_00);
	});

	it('never puts a percentage below $0', () => {
		expect(row(january({ transactions: paid(-500_00) }), CHARITY).plannedCents).toBe(0);
	});

	it('prefers an override to a fixed or percent budget, even an override of $0', () => {
		const summary = january({
			transactions: paid(5_000_00),
			overrides: [
				{ ...JANUARY, categoryId: RENT.id, amountCents: 0, percentBp: null },
				{ ...JANUARY, categoryId: CHARITY.id, amountCents: 600_00, percentBp: null },
				{ ...JANUARY, categoryId: INVESTMENTS_OUT.id, amountCents: 75_00, percentBp: null }
			]
		});
		expect(row(summary, RENT).plannedCents).toBe(0);
		expect(row(summary, CHARITY).plannedCents).toBe(600_00);
		expect(row(summary, INVESTMENTS_OUT).plannedCents).toBe(75_00);
	});

	it('ignores overrides for other months and years', () => {
		const overrides = [
			{ ...FEBRUARY, categoryId: RENT.id, amountCents: 1, percentBp: null },
			{ year: 2028, month: 1, categoryId: RENT.id, amountCents: 2, percentBp: null }
		];
		expect(row(january({ overrides }), RENT).plannedCents).toBe(1_000_00);
	});

	it('uses planned income for a percentage in a future month, overrides included', () => {
		const data = household({ transactions: [entry('2027-02-01', PAY, 200_00)] });
		expect(row(summarizeMonth(data, FEBRUARY, '2027-01-31'), CHARITY).plannedCents).toBe(500_00);
		// Once February starts, only actual income matters
		expect(row(summarizeMonth(data, FEBRUARY, '2027-02-01'), CHARITY).plannedCents).toBe(20_00);

		const overrides = [{ ...FEBRUARY, categoryId: PAY.id, amountCents: 6_000_00, percentBp: null }];
		const raised = summarizeMonth({ ...data, overrides }, FEBRUARY, '2027-01-31');
		expect(row(raised, CHARITY).plannedCents).toBe(600_00);
	});

	it('refuses to budget income as a percentage of itself', () => {
		expect(() => january({ budgets: [percent(PAY, 1000)] })).toThrow(/percent of income/);
	});
});

it('remaining is planned minus actual, negative when over budget', () => {
	const summary = january({
		transactions: [entry('2027-01-02', RENT, 1_000_00), entry('2027-01-03', FOOD, 350_00)]
	});
	expect(row(summary, RENT)).toMatchObject({ remainingCents: 0 });
	expect(row(summary, FOOD)).toMatchObject({ remainingCents: -40_00 });
});

describe('totals', () => {
	const summary = january({
		budgets: [...household().budgets, fixed(REIMBURSABLE, 999_00)],
		transactions: [
			entry('2027-01-01', PAY, 5_200_00),
			entry('2027-01-02', INVESTMENTS_IN, 100_00),
			entry('2027-01-02', RENT, 1_000_00),
			entry('2027-01-03', INVESTMENTS_OUT, 250_00),
			entry('2027-01-04', REIMBURSABLE, 80_00),
			entry('2027-01-05', CARD_PAYMENTS, 400_00, CHECKING, CARD)
		]
	});

	it('add up only the categories that count', () => {
		// Planned: rent 1,000 + charity 10% of 5,300 + food 310
		expect(summary.expenseTotals).toEqual({
			plannedCents: 1_840_00,
			actualCents: 1_250_00,
			remainingCents: 590_00
		});
	});

	it('show income as planned, actual and difference, by category and in total', () => {
		expect(
			summary.income.map((r) => [r.category.name, r.plannedCents, r.actualCents, r.differenceCents])
		).toEqual([
			['PAY', 5_000_00, 5_200_00, 200_00],
			['INVESTMENTS', 0, 100_00, 100_00]
		]);
		expect(summary.incomeTotals).toEqual({
			plannedCents: 5_000_00,
			actualCents: 5_300_00,
			differenceCents: 300_00
		});
	});

	it('list the other categories separately', () => {
		expect(summary.uncounted.map((r) => [r.category.name, r.actualCents])).toEqual([
			['REIMBURSABLE', 80_00],
			['CC PAYMENTS', 400_00]
		]);
	});

	it('keep the two INVESTMENTS categories apart', () => {
		expect(row(summary, INVESTMENTS_OUT).actualCents).toBe(250_00);
		expect(row(summary, INVESTMENTS_IN).actualCents).toBe(100_00);
	});

	it('follow the counts setting rather than the name', () => {
		const categories = CATEGORIES.map((c) =>
			c.id === FOOD.id ? { ...c, countsTowardTotals: false } : c
		);
		const result = january({ categories, transactions: [entry('2027-01-03', FOOD, 40_00)] });
		expect(result.expenseTotals.actualCents).toBe(0);
		expect(result.uncounted.map((r) => r.category.name)).toContain('FOOD');
	});
});

describe('surplus', () => {
	it('is actual counted income minus actual counted expenses', () => {
		const transactions = [
			entry('2027-01-01', PAY, 2_000_00),
			entry('2027-01-02', RENT, 1_000_00),
			entry('2027-01-03', REIMBURSABLE, 500_00),
			entry('2027-01-04', CARD_PAYMENTS, 700_00, CHECKING, CARD)
		];
		expect(january({ transactions }).surplusCents).toBe(1_000_00);
	});

	it('is negative in a shortfall', () => {
		const transactions = [entry('2027-01-02', RENT, 1_000_00)];
		expect(january({ transactions }).surplusCents).toBe(-1_000_00);
	});

	it('counts Reimbursable both ways when asked, without changing any other total', () => {
		const transactions = [
			entry('2027-01-01', PAY, 2_000_00),
			entry('2027-01-03', REIMBURSABLE, 500_00),
			entry('2027-01-20', REIMBURSABLE, -100_00),
			entry('2027-01-21', CARD_PAYMENTS, 700_00, CHECKING, CARD),
			entry('2027-02-03', REIMBURSABLE, -400_00)
		];
		const data = household({ transactions });
		const paidOut = summarizeMonth(data, JANUARY, '2027-02-15');
		const paidBack = summarizeMonth(data, FEBRUARY, '2027-02-15');

		expect(surplusOf(paidOut, true)).toBe(1_600_00);
		expect(surplusOf(paidBack, true)).toBe(400_00);
		// Once it is all paid back, both months together are the same either way
		expect(surplusOf(paidOut, false) + surplusOf(paidBack, false)).toBe(2_000_00);

		expect(paidBack.incomeTotals.actualCents).toBe(0);
		expect(paidBack.expenseTotals.actualCents).toBe(0);
		expect(row(paidOut, CHARITY).plannedCents).toBe(200_00);
	});

	it('is the same either way without anything reimbursable', () => {
		const summary = january({ transactions: [entry('2027-01-01', PAY, 5_00)] });
		expect(summary.reimbursableCents).toBe(0);
		expect(surplusOf(summary, true)).toBe(surplusOf(summary, false));
	});
});

describe('archived categories', () => {
	const categories = archive(FOOD);

	it('disappear, with their budget, in a month without activity', () => {
		const summary = january({ categories });
		expect(summary.expenses.map((r) => r.category.name)).not.toContain('FOOD');
		expect(summary.expenseTotals.plannedCents).toBe(1_000_00);
	});

	it('appear, with their budget, in a month with activity', () => {
		const summary = january({ categories, transactions: [entry('2027-01-03', FOOD, 40_00)] });
		expect(row(summary, FOOD)).toMatchObject({ plannedCents: 310_00, actualCents: 40_00 });
		expect(summary.expenseTotals.plannedCents).toBe(1_310_00);
	});

	it('still appear when their activity cancels out', () => {
		const transactions = [entry('2027-01-03', FOOD, 40_00), entry('2027-01-04', FOOD, -40_00)];
		expect(row(january({ categories, transactions }), FOOD).actualCents).toBe(0);
	});

	it('leave planned income too, so future percentages ignore them', () => {
		const data = household({ categories: archive(PAY) });
		expect(row(summarizeMonth(data, FEBRUARY, TODAY), CHARITY).plannedCents).toBe(0);
	});
});

it('orders categories by sort order', () => {
	const categories = CATEGORIES.map((c) => (c.id === FOOD.id ? { ...c, sortOrder: 0 } : c));
	expect(january({ categories }).expenses.map((r) => r.category.name)).toEqual([
		'FOOD',
		'RENT',
		'CHARITY',
		'INVESTMENTS'
	]);
});

it('splits the expense total into its expense and saving rows', () => {
	const summary = january({
		budgets: [fixed(FOOD, 300_00), fixed(RETIREMENT, 500_00)],
		transactions: [
			entry('2027-01-03', FOOD, 100_00),
			entry('2027-01-04', RETIREMENT, 200_00, CHECKING, IRA),
			entry('2027-01-05', RETIREMENT, 50_00, IRA, CHECKING)
		]
	});
	expect(summary.expenseSubtotals).toEqual({
		plannedCents: 300_00,
		actualCents: 100_00,
		remainingCents: 200_00
	});
	expect(summary.savingSubtotals).toEqual({
		plannedCents: 500_00,
		actualCents: 150_00,
		remainingCents: 350_00
	});
	expect(summary.expenseTotals).toEqual({
		plannedCents: 800_00,
		actualCents: 250_00,
		remainingCents: 550_00
	});
});

it.each([
	[0, 100, 0],
	[25, 100, 25],
	[100, 100, 100],
	[250, 100, 100],
	[-20, 100, 0],
	[5, 0, 100],
	[0, 0, 0]
])('fills the progress bar for %i of %i cents to %i%%', (actual, planned, percent) => {
	expect(progressPercent(actual, planned)).toBe(percent);
});

describe('percentages', () => {
	it('compares an amount with income, and with nothing when there is no income', () => {
		expect(percentageOf(250_00, 1_000_00)).toBe(25);
		expect(percentageOf(-50_00, 1_000_00)).toBe(-5);
		expect(percentageOf(250_00, 0)).toBeNull();
		expect(percentageOf(250_00, -10_00)).toBeNull();
	});

	it.each([
		[25, '25%'],
		[33.4, '33%'],
		[120, '120%'],
		[0, '0%'],
		[0.2, '<1%'],
		[-0.2, '0%'],
		[-5, '-5%']
	])('writes %d as %s', (percentage, text) => {
		expect(formatPercentage(percentage)).toBe(text);
	});
});

describe('spendingSlices', () => {
	const rows = (...amounts: number[]) =>
		amounts.map((actualCents, i) => ({
			category: { ...FOOD, id: i + 1 },
			plannedCents: 0,
			actualCents,
			remainingCents: -actualCents,
			percentBp: null
		}));
	const shape = (...amounts: number[]) =>
		spendingSlices(rows(...amounts)).map((s) => [s.category?.id ?? 'rest', s.actualCents]);

	it('puts the largest first and leaves out what was not spent', () => {
		expect(shape(10, 0, 30, -20, 60)).toEqual([
			[5, 60],
			[3, 30],
			[1, 10]
		]);
		expect(spendingSlices(rows(10, 0, 30, -20, 60)).map((s) => s.percentage)).toEqual([60, 30, 10]);
	});

	it('gathers everything after the five largest', () => {
		expect(shape(7, 6, 5, 4, 3, 2, 1)).toEqual([
			[1, 7],
			[2, 6],
			[3, 5],
			[4, 4],
			[5, 3],
			['rest', 3]
		]);
	});

	it('shows a sixth category by name instead of gathering it alone', () => {
		expect(shape(6, 5, 4, 3, 2, 1).at(-1)).toEqual([6, 1]);
	});

	it('is empty when nothing was spent', () => {
		expect(shape(0, -5)).toEqual([]);
	});
});

describe('the main figure beside an expense', () => {
	const totals = (plannedCents: number, actualCents: number) => ({
		plannedCents,
		actualCents,
		remainingCents: plannedCents - actualCents
	});

	it.each([
		['left', 100_00, 60_00, '$40 left', '$60 of $100 spent'],
		['left', 100_00, 125_50, '$25.50 over', '$125.50 of $100 spent'],
		['spent', 100_00, 60_00, '$60 spent', '$40 left, $100 budget'],
		['spent', 100_00, 125_50, '$125.50 spent', '$25.50 over, $100 budget'],
		['used', 100_00, 60_00, '60% used', '$60 of $100 spent'],
		['used', 100_00, 125_50, '126% used', '$125.50 of $100 spent'],
		['used', 0, 60_00, 'No budget', '$60 of $0 spent']
	] as const)('%s: %i planned, %i spent', (figure, planned, actual, main, detail) => {
		expect(formatSpending(totals(planned, actual), figure, 'spent')).toBe(main);
		expect(formatSpendingDetail(totals(planned, actual), figure, 'spent')).toBe(detail);
	});
});
