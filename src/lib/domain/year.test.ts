import { describe, expect, it } from 'vitest';
import { summarizeMonth, type BudgetData } from './month.ts';
import {
	archive,
	CARD,
	CARD_PAYMENTS,
	CHECKING,
	entry,
	fixed,
	FOOD,
	household,
	INVESTMENTS_IN,
	PAY,
	percent,
	REIMBURSABLE,
	RENT,
	CHARITY
} from './test-data.ts';
import type { Category } from './types.ts';
import { summarizeYear, type YearSummary } from './year.ts';

/** Ten days into a 31-day month, with two months behind it. */
const TODAY = '2027-03-10';

const year = (changes: Partial<BudgetData> = {}, today = TODAY) =>
	summarizeYear(household(changes), 2027, today);

function row(summary: YearSummary, category: Category) {
	const found = [...summary.expenses, ...summary.uncounted].find(
		(r) => r.category.id === category.id
	);
	if (!found) throw new Error(`${category.name} is not shown`);
	return found;
}

function toDate(summary: YearSummary) {
	if (!summary.yearToDate) throw new Error('The year has not started');
	return summary.yearToDate;
}

describe('category grid', () => {
	const summary = year({
		overrides: [
			{ year: 2027, month: 2, categoryId: FOOD.id, amountCents: 400_00, percentBp: null }
		],
		transactions: [
			entry('2027-01-05', FOOD, 300_00),
			entry('2027-02-05', FOOD, 410_00),
			entry('2027-03-10', FOOD, 50_00),
			entry('2027-03-11', FOOD, 7_00),
			entry('2027-06-01', FOOD, 90_00),
			entry('2026-12-31', FOOD, 1_00),
			entry('2028-01-01', FOOD, 1_00)
		]
	});
	const food = row(summary, FOOD);

	it('shows spent and remaining for each month', () => {
		expect(food.months).toHaveLength(12);
		expect(food.months.slice(0, 4)).toEqual([
			{ plannedCents: 310_00, actualCents: 300_00, remainingCents: 10_00 },
			{ plannedCents: 400_00, actualCents: 410_00, remainingCents: -10_00 },
			{ plannedCents: 310_00, actualCents: 57_00, remainingCents: 253_00 },
			{ plannedCents: 310_00, actualCents: 0, remainingCents: 310_00 }
		]);
	});

	it('adds the 12 monthly plans into the annual budget', () => {
		expect(food.annualBudgetCents).toBe(11 * 310_00 + 400_00);
	});

	it('leaves transactions after today out of every to-date figure, but not their month', () => {
		expect(food.spentToDateCents).toBe(760_00);
		expect(food.percentUsedBp).toBe(1995); // 760 ÷ 3,810 = 19.95%
		expect(food.averagePerElapsedMonthCents).toBe(253_33);
		expect(food.annualRemainingCents).toBe(3_050_00);
		expect(food.months[5].actualCents).toBe(90_00);
	});

	it('includes transactions once their date arrives', () => {
		const transactions = [entry('2027-03-11', FOOD, 7_00)];
		expect(row(year({ transactions }, '2027-03-10'), FOOD).spentToDateCents).toBe(0);
		expect(row(year({ transactions }, '2027-03-11'), FOOD).spentToDateCents).toBe(7_00);
	});

	it('totals the counted categories and lists the others separately', () => {
		const result = year({
			transactions: [
				entry('2027-01-01', RENT, 1_000_00),
				entry('2027-01-02', FOOD, 200_00),
				entry('2027-01-03', REIMBURSABLE, 80_00),
				entry('2027-01-04', CARD_PAYMENTS, 400_00, CHECKING, CARD)
			]
		});
		expect(result.expenseTotals.spentToDateCents).toBe(1_200_00);
		expect(result.expenseTotals.annualBudgetCents).toBe(
			result.expenses.reduce((total, r) => total + r.annualBudgetCents, 0)
		);
		expect(result.uncounted.map((r) => [r.category.name, r.spentToDateCents])).toEqual([
			['REIMBURSABLE', 80_00],
			['CC PAYMENTS', 400_00]
		]);
	});

	it('has no percent used when there is no budget', () => {
		const result = year({ budgets: [], transactions: [entry('2027-01-05', FOOD, 5_00)] });
		expect(row(result, FOOD)).toMatchObject({ percentUsedBp: null, annualRemainingCents: -5_00 });
	});
});

describe('income rows', () => {
	const categories = archive(INVESTMENTS_IN);
	const transactions = [
		entry('2027-01-05', PAY, 5_200_00),
		entry('2027-02-05', PAY, 4_000_00),
		entry('2027-03-31', PAY, 5_000_00),
		entry('2027-02-10', INVESTMENTS_IN, 30_00)
	];
	const summary = year({ categories, transactions });

	it('compares each category with its plan, by month and to date', () => {
		const [pay] = summary.income;
		expect(pay.category.id).toBe(PAY.id);
		expect(pay).toMatchObject({
			annualBudgetCents: 60_000_00,
			spentToDateCents: 9_200_00, // without the pay dated after today
			percentUsedBp: 1533, // 9,200 ÷ 60,000
			averagePerElapsedMonthCents: 3_066_67,
			annualRemainingCents: 50_800_00
		});
		expect(pay.months.slice(0, 3).map((m) => m.remainingCents)).toEqual([-200_00, 1_000_00, 0]);
	});

	it('adds up to the totals and the monthly summary, archived categories included', () => {
		expect(summary.income.map((r) => r.category.id)).toEqual([PAY.id, INVESTMENTS_IN.id]);
		expect(summary.incomeTotals.spentToDateCents).toBe(9_230_00);
		expect(summary.yearToDate?.income.actualCents).toBe(9_230_00);
		summary.monthly.forEach((m, i) => {
			const received = summary.income.reduce((total, r) => total + r.months[i].actualCents, 0);
			expect(received).toBe(m.actualIncomeCents);
			expect(summary.incomeTotals.months[i].actualCents).toBe(received);
			expect(summary.incomeTotals.months[i].plannedCents).toBe(m.plannedIncomeCents);
		});
	});
});

describe('average per elapsed month', () => {
	const transactions = [entry('2027-01-01', FOOD, 90_00)];
	it.each([
		['2027-01-01', 90_00],
		['2027-01-31', 90_00],
		['2027-02-01', 45_00],
		['2027-12-31', 7_50],
		['2028-05-01', 7_50]
	])('on %s counts the current month as a full one', (today, expected) => {
		expect(row(year({ transactions }, today), FOOD).averagePerElapsedMonthCents).toBe(expected);
	});
});

describe('monthly summary', () => {
	it('shows planned and actual income and expenses, and the surplus', () => {
		const { monthly } = year({
			transactions: [
				entry('2027-01-01', PAY, 4_000_00),
				entry('2027-01-02', RENT, 1_000_00),
				entry('2027-01-03', REIMBURSABLE, 80_00)
			]
		});
		expect(monthly.map((m) => m.month)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
		expect(monthly[0]).toEqual({
			month: 1,
			plannedIncomeCents: 5_000_00,
			actualIncomeCents: 4_000_00,
			plannedExpensesCents: 1_710_00, // 1,000 + 10% of 4,000 + 310
			actualExpensesCents: 1_000_00,
			surplusCents: 3_000_00,
			reimbursableCents: -80_00
		});
	});

	it('matches the month screen for every month', () => {
		const data = household({
			categories: archive(FOOD),
			transactions: [
				entry('2027-01-01', PAY, 4_000_00),
				entry('2027-02-02', FOOD, 20_00),
				entry('2027-05-02', FOOD, 20_00),
				entry('2027-05-03', REIMBURSABLE, -30_00)
			]
		});
		summarizeYear(data, 2027, TODAY).monthly.forEach((m) => {
			const month = summarizeMonth(data, { year: 2027, month: m.month }, TODAY);
			expect(m.plannedExpensesCents).toBe(month.expenseTotals.plannedCents);
			expect(m.surplusCents).toBe(month.surplusCents);
			expect(m.reimbursableCents).toBe(month.reimbursableCents);
		});
	});
});

describe('percent budgets', () => {
	it('use actual income up to the current month and planned income after it', () => {
		const summary = year({
			transactions: [
				entry('2027-01-01', PAY, 4_000_00),
				entry('2027-03-01', PAY, 1_000_00),
				entry('2027-04-01', PAY, 9_000_00)
			]
		});
		const charity = row(summary, CHARITY);
		expect(charity.months.slice(0, 5).map((m) => m.plannedCents)).toEqual([
			400_00, 0, 100_00, 500_00, 500_00
		]);
		expect(charity.annualBudgetCents).toBe(500_00 + 9 * 500_00);
	});
});

describe('planned to date', () => {
	const planned = (changes: Partial<BudgetData>, today: string) =>
		toDate(year(changes, today)).expenses.plannedCents;
	const rentOnly = { budgets: [fixed(RENT, 1_000_00)] };

	it('takes past months in full and the current month by days elapsed, today included', () => {
		// 2 × 1,000 + 1,000 × 10 ÷ 31
		expect(planned(rentOnly, '2027-03-10')).toBe(2_322_58);
		expect(planned(rentOnly, '2027-01-01')).toBe(32_26);
	});

	it('reaches the full plan on the last day of the month', () => {
		expect(planned(rentOnly, '2027-01-31')).toBe(1_000_00);
		expect(planned(rentOnly, '2027-12-31')).toBe(12_000_00);
	});

	it('uses the real length of February', () => {
		expect(planned(rentOnly, '2027-02-14')).toBe(1_500_00);
		const leapYear = household({ budgets: [fixed(RENT, 1_000_00, 2028)] });
		const { plannedCents } = toDate(summarizeYear(leapYear, 2028, '2028-02-14')).expenses;
		expect(plannedCents).toBe(1_482_76); // 1,000 + 1,000 × 14 ÷ 29
	});

	it('prorates income too', () => {
		expect(toDate(year({}, '2027-02-14')).income.plannedCents).toBe(7_500_00);
	});

	it('uses overrides in past and current months', () => {
		const overrides = [
			{ year: 2027, month: 1, categoryId: RENT.id, amountCents: 600_00, percentBp: null },
			{ year: 2027, month: 2, categoryId: RENT.id, amountCents: 800_00, percentBp: null }
		];
		expect(planned({ ...rentOnly, overrides }, '2027-02-14')).toBe(1_000_00);
	});

	describe('for a percent budget in the current month', () => {
		const charityOnly = { budgets: [percent(CHARITY, 1000), fixed(PAY, 5_000_00)] };

		it('is not prorated', () => {
			const transactions = [entry('2027-01-01', PAY, 2_000_00)];
			expect(planned({ ...charityOnly, transactions }, '2027-01-02')).toBe(200_00);
		});

		it('ignores income dated after today, which the month itself includes', () => {
			const transactions = [entry('2027-01-01', PAY, 2_000_00), entry('2027-01-15', PAY, 3_000_00)];
			const summary = year({ ...charityOnly, transactions }, '2027-01-14');
			expect(toDate(summary).expenses.plannedCents).toBe(200_00);
			expect(row(summary, CHARITY).months[0].plannedCents).toBe(500_00);
		});

		it('is prorated when a set amount overrides it', () => {
			const overrides = [
				{ year: 2027, month: 2, categoryId: CHARITY.id, amountCents: 280_00, percentBp: null }
			];
			expect(planned({ ...charityOnly, overrides }, '2027-02-14')).toBe(140_00);
		});

		it('is never below $0', () => {
			const transactions = [entry('2027-01-01', PAY, -100_00)];
			expect(planned({ ...charityOnly, transactions }, '2027-01-14')).toBe(0);
		});
	});
});

describe('year-to-date status', () => {
	// On January 31 the whole month is planned: $1,000 of rent and $5,000 of pay
	const status = (transactions: BudgetData['transactions'], today = '2027-01-31') =>
		toDate(year({ budgets: [fixed(RENT, 1_000_00), fixed(PAY, 5_000_00)], transactions }, today));

	it.each([
		[1_320_00, 'behind', 'Behind: $320 over planned spending'],
		[1_000_01, 'behind', 'Behind: $0.01 over planned spending'],
		[1_000_00, 'ahead', 'Ahead: $0 under planned spending'],
		[679_50, 'ahead', 'Ahead: $320.50 under planned spending']
	])('for spending of %i cents is %s', (spent, expected, label) => {
		const { expenses } = status([entry('2027-01-05', RENT, spent)]);
		expect(expenses).toEqual({
			plannedCents: 1_000_00,
			actualCents: spent,
			status: expected,
			label
		});
	});

	it.each([
		[6_250_00, 'ahead', 'Ahead: $1,250 over planned income'],
		[5_000_00, 'ahead', 'Ahead: $0 over planned income'],
		[4_999_99, 'behind', 'Behind: $0.01 under planned income']
	])('for income of %i cents is %s', (received, expected, label) => {
		const { income } = status([entry('2027-01-05', PAY, received)]);
		expect(income).toEqual({
			plannedCents: 5_000_00,
			actualCents: received,
			status: expected,
			label
		});
	});

	it('leaves out transactions dated after today and categories that never count', () => {
		const { expenses, income } = status(
			[
				entry('2027-01-15', RENT, 100_00),
				entry('2027-01-16', RENT, 900_00),
				entry('2027-01-16', PAY, 5_000_00),
				entry('2027-01-10', REIMBURSABLE, 40_00)
			],
			'2027-01-15'
		);
		expect(expenses.actualCents).toBe(100_00);
		expect(income.actualCents).toBe(0);
	});

	it('looks behind early in the month after rent is paid, then evens out', () => {
		const rent = [entry('2027-01-01', RENT, 1_000_00)];
		expect(status(rent, '2027-01-01').expenses.status).toBe('behind');
		expect(status(rent, '2027-01-31').expenses.status).toBe('ahead');
	});
});

describe('past and future years', () => {
	const transactions = [entry('2027-01-05', FOOD, 120_00), entry('2027-12-31', PAY, 1_000_00)];

	it('counts a past year as fully elapsed, using actual income throughout', () => {
		const summary = year({ transactions }, '2028-01-01');
		expect(row(summary, FOOD)).toMatchObject({
			spentToDateCents: 120_00,
			averagePerElapsedMonthCents: 10_00
		});
		expect(row(summary, CHARITY).annualBudgetCents).toBe(100_00);
		expect(toDate(summary).expenses.plannedCents).toBe(summary.expenseTotals.annualBudgetCents);
	});

	it('counts a future year as not started, even when it has transactions', () => {
		const summary = year({ transactions }, '2026-12-31');
		expect(summary.yearToDate).toBeNull();
		expect(row(summary, FOOD)).toMatchObject({
			spentToDateCents: 0,
			percentUsedBp: 0,
			averagePerElapsedMonthCents: null,
			annualRemainingCents: 12 * 310_00
		});
		expect(row(summary, FOOD).months[0].actualCents).toBe(120_00);
		expect(row(summary, CHARITY).annualBudgetCents).toBe(12 * 500_00);
	});
});

describe('archived categories', () => {
	const categories = archive(FOOD);

	it('are left out of a year without activity', () => {
		const summary = year({ categories });
		expect(summary.expenses.map((r) => r.category.name)).not.toContain('FOOD');
	});

	it('budget only the months with activity, so totals match the rows', () => {
		const transactions = [entry('2027-01-05', FOOD, 20_00), entry('2027-03-05', FOOD, 30_00)];
		const summary = year({ categories, transactions });
		const food = row(summary, FOOD);
		expect(food.months.map((m) => m.plannedCents).slice(0, 4)).toEqual([310_00, 0, 310_00, 0]);
		expect(food.annualBudgetCents).toBe(620_00);
		expect(summary.expenseTotals.annualBudgetCents).toBe(
			summary.expenses.reduce((total, r) => total + r.annualBudgetCents, 0)
		);
		// Two months of rent and one of food, then 10 of March's 31 days of both
		expect(toDate(summary).expenses.plannedCents).toBe(2_310_00 + 322_58 + 100_00);
	});
});

it('adds up the surplus to date, leaving out what is dated after today', () => {
	const transactions = [
		entry('2027-01-01', PAY, 5_000_00),
		entry('2027-01-02', RENT, 1_000_00),
		entry('2027-01-03', REIMBURSABLE, 300_00),
		entry('2027-02-03', REIMBURSABLE, -200_00),
		entry('2027-02-10', PAY, 900_00),
		entry('2027-02-20', REIMBURSABLE, -100_00),
		entry('2027-02-20', PAY, 7_00)
	];
	const { yearToDate, monthly } = year({ transactions }, '2027-02-15');
	expect(yearToDate).toMatchObject({ surplusCents: 4_900_00, reimbursableCents: -100_00 });

	// Once everything has arrived, it is the same as the monthly summary
	const after = year({ transactions }, '2028-01-01').yearToDate;
	expect(after?.surplusCents).toBe(monthly.reduce((total, m) => total + m.surplusCents, 0));
	expect(after?.reimbursableCents).toBe(0);
});
