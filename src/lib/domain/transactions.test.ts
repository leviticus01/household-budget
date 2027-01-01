import { describe, expect, it } from 'vitest';
import { moneyInAndOut } from './accounts.ts';
import { summarizeMonth } from './month.ts';
import {
	ACCOUNTS,
	CARD,
	CATEGORIES,
	CHECKING,
	entry,
	fixed,
	household,
	IRA,
	PAY,
	percent,
	RENT,
	RETIREMENT,
	TRANSFERS
} from './test-data.ts';
import { canMoveBetween, canUseAccount, findRepaid } from './transactions.ts';
import type { Account, CategoryKind } from './types.ts';
import { summarizeYear } from './year.ts';

const JANUARY = { year: 2027, month: 1 };
const TODAY = '2027-01-31';

describe('findRepaid', () => {
	const repayment = {
		amountCents: -40_00,
		categoryId: 9,
		kind: 'expense',
		countsTowardTotals: false
	} as const;
	const owed = { id: 1, date: '2027-01-10', amountCents: 40_00, categoryId: 9, reimbursed: false };

	it('finds every expense of the same amount, oldest first', () => {
		const older = { ...owed, id: 3, date: '2026-11-02' };
		const sameDay = { ...owed, id: 2 };
		expect(findRepaid(repayment, [sameDay, owed, older])).toEqual([older, owed, sameDay]);
	});

	it.each([
		['a cent more', { amountCents: 40_01 }],
		['a cent less', { amountCents: 39_99 }],
		['another category', { categoryId: 8 }],
		['one already ticked', { reimbursed: true }],
		['another repayment', { amountCents: -40_00 }]
	])('leaves out %s', (_, change) => {
		expect(findRepaid(repayment, [{ ...owed, ...change }])).toEqual([]);
	});

	it.each([
		['an expense', { amountCents: 40_00 }],
		['a refund in a category that counts', { countsTowardTotals: true }],
		['income returned', { kind: 'income' as const }]
	])('finds nothing for %s', (_, change) => {
		expect(findRepaid({ ...repayment, ...change }, [owed])).toEqual([]);
	});
});

describe('which accounts each kind can use', () => {
	const [checking, card, ira] = ACCOUNTS;
	const other: Account = { id: 4, type: 'external' };

	it.each<[CategoryKind, boolean]>([
		['expense', false],
		['income', false],
		['card_payment', false],
		['transfer', true],
		['saving', true]
	])('%s with an external account: %s', (kind, allowed) => {
		expect(canUseAccount(kind, 'external')).toBe(allowed);
		expect(canUseAccount(kind, 'checking')).toBe(true);
	});

	it.each<[CategoryKind, { internal: boolean; mixed: boolean }]>([
		['transfer', { internal: true, mixed: true }],
		['card_payment', { internal: true, mixed: false }],
		['saving', { internal: false, mixed: true }],
		['expense', { internal: false, mixed: false }]
	])('%s moves between %o', (kind, { internal, mixed }) => {
		expect(canMoveBetween(kind, checking, card)).toBe(internal);
		expect(canMoveBetween(kind, checking, ira)).toBe(mixed);
		expect(canMoveBetween(kind, ira, checking)).toBe(mixed);
		expect(canMoveBetween(kind, ira, other)).toBe(false);
		expect(canMoveBetween(kind, checking, checking)).toBe(false);
	});
});

describe('money set aside', () => {
	const data = household({
		budgets: [fixed(RENT, 1_000_00), fixed(RETIREMENT, 500_00), fixed(PAY, 5_000_00)],
		transactions: [
			entry('2027-01-01', PAY, 5_000_00),
			entry('2027-01-02', RENT, 1_000_00),
			entry('2027-01-03', RETIREMENT, 500_00, CHECKING, IRA),
			entry('2027-01-20', RETIREMENT, 200_00, IRA, CHECKING)
		]
	});

	it('counts as spending, less what came back, and never as income', () => {
		const summary = summarizeMonth(data, JANUARY, TODAY);
		expect(summary.saving).toMatchObject([
			{ plannedCents: 500_00, actualCents: 300_00, remainingCents: 200_00 }
		]);
		expect(summary.expenses.map((r) => r.category.name)).not.toContain('RETIREMENT');
		expect(summary.expenseTotals).toEqual({
			plannedCents: 1_500_00,
			actualCents: 1_300_00,
			remainingCents: 200_00
		});
		expect(summary.incomeTotals.actualCents).toBe(5_000_00);
		expect(summary.surplusCents).toBe(3_700_00);
	});

	it('can be budgeted as a percentage of income', () => {
		const budgets = [percent(RETIREMENT, 1000)];
		const summary = summarizeMonth({ ...data, budgets }, JANUARY, TODAY);
		expect(summary.saving[0].plannedCents).toBe(500_00);
	});

	it('is in the year grid, its totals and the year-to-date status', () => {
		const summary = summarizeYear(data, 2027, TODAY);
		expect(summary.saving).toMatchObject([
			{ annualBudgetCents: 6_000_00, spentToDateCents: 300_00 }
		]);
		expect(summary.expenseTotals.spentToDateCents).toBe(1_300_00);
		expect(summary.yearToDate?.expenses).toMatchObject({
			plannedCents: 1_500_00,
			actualCents: 1_300_00
		});
	});

	it('leaves and returns to the account it moves through', () => {
		expect(moneyInAndOut(CHECKING, data.categories, data.transactions)).toEqual({
			moneyInCents: 5_200_00,
			moneyOutCents: 1_500_00
		});
	});

	it('refuses to guess a direction without exactly one external account', () => {
		for (const to of [null, CARD]) {
			const transactions = [entry('2027-01-03', RETIREMENT, 1, CHECKING, to)];
			expect(() => summarizeMonth({ ...data, transactions }, JANUARY, TODAY)).toThrow(/external/);
		}
	});
});

it('a transfer to an external account never counts', () => {
	const summary = summarizeMonth(
		household({
			categories: [...CATEGORIES, TRANSFERS],
			transactions: [entry('2027-01-03', TRANSFERS, 700_00, CHECKING, IRA)]
		}),
		JANUARY,
		TODAY
	);
	expect(summary.expenseTotals.actualCents).toBe(0);
	expect(summary.surplusCents).toBe(0);
	expect(summary.uncounted.find((r) => r.category === TRANSFERS)?.actualCents).toBe(700_00);
});
