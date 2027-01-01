import { expect, it } from 'vitest';
import { describeFilters, NO_FILTERS, searchOf, toggled } from './transaction-search.ts';

const names = {
	months: [{ value: '2027-01', label: 'January 2027' }],
	categories: [
		{ id: 1, name: 'Food' },
		{ id: 2, name: 'Fuel' },
		{ id: 3, name: 'Rent' }
	],
	accounts: [{ id: 1, name: 'Maple' }],
	people: [{ id: 1, name: 'Alex' }]
};
const chips = (values: Partial<typeof NO_FILTERS>) =>
	describeFilters({ ...NO_FILTERS, ...values }, names, (date) => `<${date}>`);

it('leaves out of the address whatever is not chosen', () => {
	expect(searchOf(NO_FILTERS)).toBe('view=search');
	expect(searchOf({ ...NO_FILTERS, category: '1,2', sort: 'largest' })).toBe(
		'view=search&sort=largest&category=1%2C2'
	);
});

it('adds and removes one of several values', () => {
	expect(toggled('', '3')).toBe('3');
	expect(toggled('3', '5')).toBe('3,5');
	expect(toggled('3,5', '3')).toBe('5');
	expect(toggled('3', '3')).toBe('');
});

it.each([
	[{}, []],
	[{ sort: 'largest' }, []],
	[{ from: '2027-01-01' }, ['Since <2027-01-01>']],
	[{ from: '2027-01-01', to: '2027-01-31' }, ['<2027-01-01> to <2027-01-31>']],
	[{ month: '2027-01' }, ['January 2027']],
	[{ min: '10', max: '$20' }, ['$10 to $20']],
	[{ category: '1' }, ['Category: Food']],
	[{ category: '1,2' }, ['Category: Food or Fuel']],
	[{ category: '1,2,3' }, ['3 categories']],
	[{ account: '9' }, ['Account: Unknown']],
	[{ flags: 'pending,back' }, ['Pending or Money back']],
	[{ by: '1', notes: 'gift' }, ['Notes: “gift”', 'Added by: Alex']]
])('describes %o', (values, expected) => {
	expect(chips(values).map(({ label }) => label)).toEqual(expected);
});

it('removes one filter and keeps the rest', () => {
	const [dates, category] = chips({ from: '2027-01-01', to: '2027-01-31', category: '1,2' });
	expect(dates.without).toEqual({ ...NO_FILTERS, category: '1,2' });
	expect(category.without).toEqual({ ...NO_FILTERS, from: '2027-01-01', to: '2027-01-31' });
});
