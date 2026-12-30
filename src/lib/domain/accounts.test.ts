import { expect, it } from 'vitest';
import { moneyInAndOut, typeChoices } from './accounts.ts';
import {
	CARD,
	CARD_PAYMENTS,
	CATEGORIES,
	CHECKING,
	entry,
	FOOD,
	PAY,
	REIMBURSABLE
} from './test-data.ts';

it('offers every type until the account is locked', () => {
	expect(typeChoices('credit', false)).toEqual(['checking', 'savings', 'credit', 'external']);
});

it('swaps only checking and savings once locked', () => {
	expect(typeChoices('checking', true)).toEqual(['checking', 'savings']);
	expect(typeChoices('savings', true)).toEqual(['checking', 'savings']);
	expect(typeChoices('credit', true)).toEqual(['credit']);
	expect(typeChoices('external', true)).toEqual(['external']);
});

it('adds up money in and out, whatever counts toward the budget', () => {
	const transactions = [
		entry('2027-01-01', PAY, 2_000_00),
		entry('2027-01-02', PAY, -50_00),
		entry('2027-01-03', FOOD, 150_00),
		entry('2027-01-04', FOOD, -20_00),
		entry('2027-01-05', REIMBURSABLE, 80_00),
		entry('2027-01-06', FOOD, 7_00, CARD),
		entry('2027-01-07', CARD_PAYMENTS, 300_00, CHECKING, CARD)
	];
	expect(moneyInAndOut(CHECKING, CATEGORIES, transactions)).toEqual({
		moneyInCents: 2_020_00,
		moneyOutCents: 580_00
	});
	expect(moneyInAndOut(CARD, CATEGORIES, transactions)).toEqual({
		moneyInCents: 300_00,
		moneyOutCents: 7_00
	});
});

it('refuses transactions it cannot place', () => {
	const oneSided = [entry('2027-01-10', CARD_PAYMENTS, 300_00)];
	expect(() => moneyInAndOut(CHECKING, CATEGORIES, oneSided)).toThrow(/two different accounts/);
	const unknown = [{ ...entry('2027-01-10', FOOD, 1), categoryId: 99 }];
	expect(() => moneyInAndOut(CHECKING, CATEGORIES, unknown)).toThrow(/Unknown category 99/);
});
