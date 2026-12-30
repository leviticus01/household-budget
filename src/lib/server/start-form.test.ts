import { expect, it } from 'vitest';
import { savedStartValues } from '../start-form.ts';
import { readStartForm } from './start-form.ts';

function submit(fields: Record<string, string>) {
	const form = new FormData();
	for (const [name, value] of Object.entries(fields)) form.set(name, value);
	return readStartForm(form);
}

it('reads the month and amount, and the switch only when it is on', () => {
	const fields = { month: '2027-01', amount: '$1,250.50' };
	expect(submit(fields).input).toEqual({
		month: { year: 2027, month: 1 },
		sizeCents: 1250_50,
		isBelowZero: false
	});
	expect(submit({ ...fields, isBelowZero: 'on' }).input.isBelowZero).toBe(true);
});

it('keeps what was typed when it makes no sense', () => {
	const { values, input } = submit({ month: '2027-13', amount: '-5' });
	expect(values.amount).toBe('-5');
	expect(input).toMatchObject({ month: null, sizeCents: null });
});

it('fills in a saved balance without its sign', () => {
	expect(savedStartValues(500_00)).toEqual({ amount: '500.00', isBelowZero: false });
	expect(savedStartValues(-10_00)).toEqual({ amount: '10.00', isBelowZero: true });
	expect(savedStartValues(null)).toEqual({ amount: '', isBelowZero: false });
});
