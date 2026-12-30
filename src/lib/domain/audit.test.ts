import { describe, expect, it } from 'vitest';
import { auditFigures, balanceEntry, manualEntry, pendingSides } from './audit.ts';
import { runningTotalParts } from './running-total.ts';
import {
	ACCOUNTS,
	CARD,
	CARD_PAYMENTS,
	CHECKING,
	entry,
	FOOD,
	household,
	IRA,
	PAY,
	REIMBURSABLE,
	RETIREMENT
} from './test-data.ts';

const OWN = ACCOUNTS.filter((account) => account.type !== 'external');
const checking = (cents: number) => balanceEntry(false, cents, false);
const card = (cents: number) => balanceEntry(true, cents, false);

describe('balanceEntry', () => {
	it.each([
		['checking adds', false, false, 500],
		['overdrawn checking subtracts', false, true, -500],
		['a card subtracts what is owed', true, false, -500],
		['an overpaid card adds', true, true, 500]
	])('%s', (_, isCredit, isReversed, cents) => {
		expect(balanceEntry(isCredit, 500, isReversed)).toEqual({ isCredit, cents });
	});

	it('never makes a negative zero', () => {
		expect(card(0).cents).toBe(0);
	});
});

it('typed amounts add to checking and subtract from credit, unless they go the other way', () => {
	expect(manualEntry('checking_in', 500)).toEqual({ isCredit: false, cents: 500 });
	expect(manualEntry('credit_charge', 500)).toEqual({ isCredit: true, cents: -500 });
	expect(manualEntry('checking_out', 500)).toEqual({ isCredit: false, cents: -500 });
	expect(manualEntry('credit_back', 500)).toEqual({ isCredit: true, cents: 500 });
});

describe('pendingSides', () => {
	const DATE = '2027-01-05';
	const sides = (...[category, ...rest]: Parameters<typeof entryOf>) =>
		pendingSides(entryOf(category, ...rest), category.kind, OWN).map(({ account, cents }) => [
			account.id,
			cents
		]);
	const entryOf = (category: typeof FOOD, cents: number, from?: number, to?: number) =>
		entry(DATE, category, cents, from, to ?? null);

	it('follows the money for spending, refunds and income', () => {
		expect(sides(FOOD, 50)).toEqual([[CHECKING, -50]]);
		expect(sides(FOOD, 50, CARD)).toEqual([[CARD, -50]]);
		expect(sides(FOOD, -50, CARD)).toEqual([[CARD, 50]]);
		expect(sides(PAY, 50)).toEqual([[CHECKING, 50]]);
	});

	it('lists a card payment for both accounts, and a move outside for one', () => {
		expect(sides(CARD_PAYMENTS, 50, CHECKING, CARD)).toEqual([
			[CHECKING, -50],
			[CARD, 50]
		]);
		expect(sides(RETIREMENT, 50, CHECKING, IRA)).toEqual([[CHECKING, -50]]);
		expect(sides(RETIREMENT, 50, IRA, CHECKING)).toEqual([[CHECKING, 50]]);
	});
});

describe('auditFigures', () => {
	it('takes credit from checking, with what is pending', () => {
		const figures = auditFigures(
			[checking(1_000_00), checking(200_00), card(300_00), card(50_00)],
			[manualEntry('checking_out', 40_00), manualEntry('credit_charge', 10_00)],
			{ startCents: 500_00, addedCents: 280_00 }
		);
		expect(figures).toEqual({
			checkingCents: 1_200_00,
			pendingCheckingCents: -40_00,
			creditCents: -350_00,
			pendingCreditCents: -10_00,
			actualCents: 800_00,
			runningTotalCents: 780_00,
			differenceCents: 20_00,
			suggestedStartCents: 520_00
		});
	});

	it('suggests a starting balance that leaves no difference, even below zero', () => {
		for (const owed of [0, 1_00, 2_000_00]) {
			const balances = [checking(1_000_00), card(owed)];
			const { suggestedStartCents } = auditFigures(balances, [], {
				startCents: 5_00,
				addedCents: 700_00
			});
			const again = auditFigures(balances, [], {
				startCents: suggestedStartCents,
				addedCents: 700_00
			});
			expect(again.differenceCents).toBe(0);
		}
	});

	it('has no difference without a starting balance, but still suggests one', () => {
		expect(
			auditFigures([checking(1_000_00)], [], { startCents: null, addedCents: -100_00 })
		).toMatchObject({
			runningTotalCents: null,
			differenceCents: null,
			suggestedStartCents: 1_100_00
		});
	});
});

it('the running total always counts Reimbursable, and only its own month', () => {
	const data = household({
		transactions: [
			entry('2027-01-05', REIMBURSABLE, 100_00),
			entry('2027-02-05', FOOD, 30_00),
			entry('2027-02-06', REIMBURSABLE, 20_00),
			entry('2027-03-01', FOOD, 999_00)
		]
	});
	const starts = [{ year: 2027, month: 1, balanceCents: 1_000_00 }];
	const february = { year: 2027, month: 2 };
	expect(runningTotalParts({ ...data, starts }, february)).toEqual({
		startCents: 900_00,
		addedCents: -50_00
	});
	expect(runningTotalParts({ ...data, starts: [] }, february).startCents).toBeNull();
});
