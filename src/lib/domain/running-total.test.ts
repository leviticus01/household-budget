import { describe, expect, it } from 'vitest';
import { summarizeMonth, surplusFigures } from './month.ts';
import {
	externalTransfers,
	monthStart,
	startingBalance,
	type RunningTotalStart
} from './running-total.ts';
import {
	CARD,
	CARD_PAYMENTS,
	CATEGORIES,
	CHECKING,
	entry,
	FOOD,
	household,
	IRA,
	PAY,
	REIMBURSABLE,
	RETIREMENT,
	TRANSFERS
} from './test-data.ts';

const month = (year: number, number: number) => ({ year, month: number });
const start = (year: number, number: number, balanceCents: number): RunningTotalStart => ({
	...month(year, number),
	balanceCents
});

const TRANSACTIONS = [
	entry('2026-12-31', FOOD, 999_00),
	entry('2027-01-01', PAY, 2_000_00),
	entry('2027-01-10', FOOD, 150_00, CARD),
	entry('2027-01-11', FOOD, -20_00),
	entry('2027-01-12', RETIREMENT, 500_00, CHECKING, IRA),
	entry('2027-01-13', RETIREMENT, 100_00, IRA, CHECKING),
	entry('2027-01-14', REIMBURSABLE, 80_00),
	entry('2027-01-31', CARD_PAYMENTS, 300_00, CHECKING, CARD),
	entry('2027-02-01', FOOD, 10_00)
];
// January: 2,000 − 130 of food − 400 set aside. The card payment changes nothing.
const JANUARY_SURPLUS = 1_470_00;

function begins(
	starts: RunningTotalStart[],
	period: { year: number; month: number },
	countReimbursable = true
) {
	const data = household({ transactions: TRANSACTIONS });
	return startingBalance(monthStart({ ...data, starts }, period), countReimbursable);
}

describe('starting balance', () => {
	it('is unknown before the first one entered', () => {
		expect(begins([], month(2027, 1))).toBeNull();
		expect(begins([start(2027, 2, 5_00)], month(2027, 1))).toBeNull();
	});

	it('is the one entered for the month, zero included', () => {
		for (const cents of [1_000_00, 0, -25_00]) {
			expect(begins([start(2027, 1, cents)], month(2027, 1))).toEqual({
				cents,
				isEntered: true,
				carriedCents: null
			});
		}
	});

	it("is otherwise the previous month's running total", () => {
		const starts = [start(2027, 1, 1_000_00)];
		const february = 1_000_00 + JANUARY_SURPLUS - 80_00;
		expect(begins(starts, month(2027, 2))).toEqual({
			cents: february,
			isEntered: false,
			carriedCents: february
		});
		// Across months without transactions, and across years
		expect(begins(starts, month(2028, 3))?.cents).toBe(february - 10_00);
	});

	it('leaves Reimbursable out when the surplus does', () => {
		expect(begins([start(2027, 1, 0)], month(2027, 2), false)?.cents).toBe(JANUARY_SURPLUS);
	});

	it('uses an entered one over the carried one, and carries on from it', () => {
		const starts = [start(2027, 2, 900_00), start(2027, 1, 1_000_00)];
		expect(begins(starts, month(2027, 2))).toEqual({
			cents: 900_00,
			isEntered: true,
			carriedCents: 1_000_00 + JANUARY_SURPLUS - 80_00
		});
		expect(begins(starts, month(2027, 3))?.cents).toBe(890_00);
	});
});

it("adds up to the same surplus as the month's summary", () => {
	const january = TRANSACTIONS.filter((t) => t.date.startsWith('2027-01'));
	const data = household({ transactions: january });
	const { surplusCents, reimbursableCents } = summarizeMonth(data, month(2027, 1), '2027-01-31');
	expect(surplusFigures(data)).toEqual({ surplusCents, reimbursableCents });
	expect(surplusCents).toBe(JANUARY_SURPLUS);
	expect(reimbursableCents).toBe(-80_00);
});

describe('transfers', () => {
	const SAVINGS = 4;
	const data = household({
		accounts: [...household().accounts, { id: SAVINGS, type: 'savings' }],
		categories: [...CATEGORIES, TRANSFERS]
	});
	const transferred = (...transactions: ReturnType<typeof entry>[]) =>
		externalTransfers({ ...data, transactions });

	it('takes off money sent to an external account, and adds money from one', () => {
		expect(transferred(entry('2027-01-05', TRANSFERS, 500_00, CHECKING, IRA))).toBe(-500_00);
		expect(transferred(entry('2027-01-05', TRANSFERS, 200_00, IRA, CHECKING))).toBe(200_00);
	});

	it('ignores moves between your own accounts, card payments and money already in the surplus', () => {
		expect(
			transferred(
				entry('2027-01-05', TRANSFERS, 1_00, CHECKING, SAVINGS),
				entry('2027-01-05', CARD_PAYMENTS, 2_00, CHECKING, CARD),
				entry('2027-01-05', RETIREMENT, 3_00, CHECKING, IRA),
				entry('2027-01-05', FOOD, 4_00)
			)
		).toBe(0);
	});

	it('count in their own month, and in what later months carry forward', () => {
		const transactions = [
			entry('2026-12-31', TRANSFERS, 999_00, CHECKING, IRA),
			entry('2027-01-05', TRANSFERS, 500_00, CHECKING, IRA),
			entry('2027-02-05', TRANSFERS, 200_00, IRA, CHECKING)
		];
		const at = (number: number) =>
			monthStart(
				{ ...data, transactions, starts: [start(2027, 1, 1_000_00)] },
				month(2027, number)
			);
		expect(at(1).transferredCents).toBe(-500_00);
		expect(startingBalance(at(2), true)?.cents).toBe(500_00);
		expect(at(2).transferredCents).toBe(200_00);
		expect(startingBalance(at(3), true)?.cents).toBe(700_00);
		expect(at(3).transferredCents).toBe(0);
	});
});
