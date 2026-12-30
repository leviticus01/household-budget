import { expect, it } from 'vitest';
import { readCategoryForm, readPlanForm } from './settings-forms.ts';

function form(fields: Record<string, string>): FormData {
	const data = new FormData();
	for (const [name, value] of Object.entries(fields)) data.set(name, value);
	return data;
}

it('reads an amount or a percentage, whichever was chosen', () => {
	const fields = { id: '5', size: '12.5', month: '3' };
	expect(readPlanForm(form({ ...fields, rule: 'fixed' }), 2030)).toMatchObject({
		month: 3,
		input: { categoryId: 5, year: 2030, rule: 'fixed', size: 12_50 }
	});
	expect(readPlanForm(form({ ...fields, rule: 'percent_of_income' }), 2030)).toMatchObject({
		values: { size: '12.5', month: '3' },
		input: { size: 1250 }
	});
});

it('leaves out what it cannot read, and keeps it as typed', () => {
	const read = readPlanForm(form({ id: 'x', rule: 'fixed', size: '-5', month: 'May' }), 2030);
	expect(read).toEqual({
		values: { rule: 'fixed', size: '-5', month: 'May' },
		month: 0,
		input: { categoryId: null, year: 2030, rule: 'fixed', size: null }
	});
});

it('treats a missing switch as off', () => {
	expect(readCategoryForm(form({ name: 'Pets', kind: 'expense' })).countsTowardTotals).toBe(false);
	expect(readCategoryForm(form({ counts: 'on' })).countsTowardTotals).toBe(true);
});
