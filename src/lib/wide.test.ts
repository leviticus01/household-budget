import { expect, it } from 'vitest';
import { counterpart } from './wide.ts';

const at = (address: string, isWide: boolean) =>
	counterpart(new URL(address, 'http://localhost'), isWide);

it.each([
	['/month', '/overview'],
	['/month?month=2026-11&start=1', '/overview?month=2026-11&start=1'],
	['/year?year=2025', '/overview?year=2025'],
	['/overview', null],
	['/transactions?month=2026-11', null]
])('on desktop, %s becomes %s', (address, expected) => {
	expect(at(address, true)).toBe(expected);
});

it.each([
	['/overview', '/month'],
	['/overview?month=2026-11', '/month?month=2026-11'],
	['/overview?year=2025', '/year?year=2025'],
	['/month', null],
	['/year', null]
])('on a phone, %s becomes %s', (address, expected) => {
	expect(at(address, false)).toBe(expected);
});
