import { describe, expect, it } from 'vitest';
import { formatMonthPlans, formatPlan, parsePercent, planTotals, plansToKeep } from './budgets.ts';
import { summarizeMonth } from './month.ts';
import {
	entry,
	FOOD,
	household,
	PAY,
	percent,
	REIMBURSABLE,
	RENT,
	RETIREMENT,
	CHARITY
} from './test-data.ts';

describe('parsePercent', () => {
	it.each([
		['10', 1000],
		['10%', 1000],
		[' 12.5 % ', 1250],
		['12.34', 1234],
		['.5', 50],
		['0', 0],
		['100', 10_000]
	])('reads %j', (text, basisPoints) => {
		expect(parsePercent(text)).toBe(basisPoints);
	});

	it.each(['', '%', '.', '-5', '100.01', '101', '12.345', '1,0', 'ten'])('refuses %j', (text) => {
		expect(parsePercent(text)).toBeNull();
	});
});

it('formats set amounts and percentages', () => {
	expect(formatPlan({ amountCents: 400_00, percentBp: null })).toBe('$400');
	expect(formatPlan({ amountCents: null, percentBp: 1250 })).toBe('12.5% of income');
});

it('gathers neighboring months with the same budget', () => {
	const ten = { amountCents: null, percentBp: 1000 };
	const amount = (amountCents: number) => ({ amountCents, percentBp: null });
	expect(
		formatMonthPlans([
			{ month: 1, ...ten },
			{ month: 2, ...ten },
			{ month: 3, ...amount(500_00) },
			{ month: 5, ...amount(500_00) },
			{ month: 6, ...amount(0) }
		])
	).toBe('Jan–Feb 10% of income, Mar $500, May $500, Jun $0');
	expect(formatMonthPlans([])).toBe('');
});

describe('plansToKeep', () => {
	const tenPercent = { amountCents: null, percentBp: 1000 };

	it('covers the months before the change that have no budget of their own', () => {
		expect(plansToKeep({ amountCents: 400_00, percentBp: null }, [2, 9], 5)).toEqual([
			{ month: 1, amountCents: 400_00, percentBp: null },
			{ month: 3, amountCents: 400_00, percentBp: null },
			{ month: 4, amountCents: 400_00, percentBp: null }
		]);
	});

	it('has nothing to keep when the change starts in January', () => {
		expect(plansToKeep(tenPercent, [], 1)).toEqual([]);
	});

	it('keeps $0 when there was no budget', () => {
		expect(plansToKeep(undefined, [], 2)).toEqual([{ month: 1, amountCents: 0, percentBp: null }]);
	});

	it('leaves an earlier month following its income after a percent changes', () => {
		const overrides = plansToKeep(tenPercent, [], 3).map((plan) => ({
			...plan,
			year: 2027,
			categoryId: CHARITY.id
		}));
		const planned = (month: number, incomeCents: number) =>
			summarizeMonth(
				household({
					budgets: [percent(CHARITY, 1200)],
					overrides,
					transactions: [entry(`2027-0${month}-05`, PAY, incomeCents)]
				}),
				{ year: 2027, month },
				'2027-06-01'
			).expenses.find((r) => r.category.id === CHARITY.id);
		expect(planned(1, 5_000_00)).toMatchObject({ plannedCents: 500_00, percentBp: 1000 });
		// As when an old paycheck is corrected
		expect(planned(1, 5_200_00)).toMatchObject({ plannedCents: 520_00 });
		expect(planned(3, 5_000_00)).toMatchObject({ plannedCents: 600_00, percentBp: 1200 });
	});
});

describe('planTotals', () => {
	const fixed = (amountCents: number) => ({ amountCents, percentBp: null });
	const share = (percentBp: number) => ({ amountCents: null, percentBp });
	const pay = { category: PAY, budget: fixed(5_000_00), months: [] };

	it('adds up each kind, with percentages of planned income', () => {
		expect(
			planTotals([
				pay,
				{ category: RENT, budget: fixed(1_000_00), months: [] },
				{ category: CHARITY, budget: share(1000), months: [] },
				{ category: FOOD, budget: null, months: [] },
				{ category: RETIREMENT, budget: fixed(200_00), months: [] },
				{ category: REIMBURSABLE, budget: fixed(999_00), months: [] }
			])
		).toEqual({
			income: { monthlyCents: 5_000_00, annualCents: 60_000_00 },
			expenses: { monthlyCents: 1_500_00, annualCents: 18_000_00 },
			saving: { monthlyCents: 200_00, annualCents: 2_400_00 },
			leftOver: { monthlyCents: 3_300_00, annualCents: 39_600_00 }
		});
	});

	it('counts budgets for single months in the year only, and percentages of that month', () => {
		const totals = planTotals([
			{ ...pay, months: [{ month: 3, ...fixed(8_000_00) }] },
			{ category: CHARITY, budget: share(1000), months: [{ month: 4, ...fixed(0) }] },
			{ category: FOOD, budget: null, months: [{ month: 12, ...fixed(50_00) }] }
		]);
		expect(totals.income).toEqual({ monthlyCents: 5_000_00, annualCents: 63_000_00 });
		// Ten months at $500, March at $800, nothing in April, and December's food
		expect(totals.expenses).toEqual({ monthlyCents: 500_00, annualCents: 5_850_00 });
	});

	it('has less than nothing left over when more is planned than comes in', () => {
		expect(
			planTotals([{ category: RENT, budget: fixed(10_00), months: [{ month: 1, ...fixed(0) }] }])
				.leftOver
		).toEqual({ monthlyCents: -10_00, annualCents: -110_00 });
	});

	it('leaves out archived categories', () => {
		const archived = { ...FOOD, active: false };
		expect(planTotals([{ category: archived, budget: fixed(50_00), months: [] }]).expenses).toEqual(
			{ monthlyCents: 0, annualCents: 0 }
		);
	});
});
