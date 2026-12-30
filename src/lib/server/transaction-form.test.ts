import { expect, it } from 'vitest';
import { readTransactionForm } from './transaction-form.ts';

function read(fields: Record<string, string>) {
	const form = new FormData();
	for (const [name, value] of Object.entries(fields)) form.set(name, value);
	return readTransactionForm(form);
}

it('turns what was typed into input for the service', () => {
	const { input } = read({
		amount: '$1,200.50',
		date: '2027-01-05',
		description: 'Pay card',
		categoryId: '20',
		accountId: '1',
		toAccountId: '3',
		notes: 'January'
	});
	expect(input).toEqual({
		amountCents: 1_200_50,
		date: '2027-01-05',
		description: 'Pay card',
		categoryId: 20,
		accountId: 1,
		toAccountId: 3,
		notes: 'January',
		reimbursed: false,
		pending: false
	});
});

it('makes money back negative, and keeps the amount as typed', () => {
	const { input, values } = read({ amount: '20', moneyBack: 'on', reimbursed: 'on' });
	expect(input).toMatchObject({ amountCents: -20_00, reimbursed: true });
	expect(values).toMatchObject({ amount: '20', moneyBack: true, reimbursed: true });
});

it('reads the pending tick', () => {
	const { input, values } = read({ pending: 'on' });
	expect(input.pending).toBe(true);
	expect(values.pending).toBe(true);
});

it('reads missing or meaningless fields as missing', () => {
	expect(read({ moneyBack: 'on' }).input).toMatchObject({ amountCents: null, categoryId: null });
	expect(read({ amount: '-5', categoryId: '1.5', accountId: '-1' }).input).toMatchObject({
		amountCents: null,
		categoryId: null,
		accountId: null
	});
});
