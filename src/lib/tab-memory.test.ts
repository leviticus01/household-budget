import { expect, it } from 'vitest';
import { placeOf, tabOf } from './tab-memory.ts';

const place = (address: string) => placeOf(new URL(address, 'http://localhost'));

it.each([
	['/month', '/month'],
	['/month?month=2026-11', '/month?month=2026-11'],
	['/month?month=2026-11&arrange=1', '/month?month=2026-11'],
	['/month?start=1&month=2026-11', '/month?month=2026-11'],
	['/year?year=2025', '/year?year=2025'],
	[
		'/transactions?month=all&category=4&q=gas+%26+oil&edit=9#t9',
		'/transactions?month=all&category=4&q=gas+%26+oil'
	],
	[
		'/transactions?view=search&account=&min=5&pending=yes&sort=oldest',
		'/transactions?view=search&sort=oldest&min=5&pending=yes'
	],
	[
		'/transactions?view=search&from=2026-12-15&to=2027-01-15&edit=9',
		'/transactions?view=search&from=2026-12-15&to=2027-01-15'
	],
	['/transactions?view=todo&/flag', '/transactions?view=todo'],
	['/transactions?month=2026-11&/update', '/transactions?month=2026-11'],
	['/transactions?repaid=9#t9', '/transactions'],
	['/menu/budgets?year=2027&edit=3', '/menu/budgets?year=2027']
])('%s reopens at %s', (address, expected) => {
	expect(place(address)).toBe(expected);
});

it.each(['/transactions/new', '/', '/login', '/toString'])('%s is not in a tab', (address) => {
	expect(tabOf(address)).toBeNull();
	expect(place(address)).toBeNull();
});
