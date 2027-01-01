import { expect, it } from 'vitest';
import { countsReimbursable } from './preferences.ts';

it.each([
	{ showReimbursableSwitch: true, countReimbursable: true, expected: true },
	{ showReimbursableSwitch: true, countReimbursable: false, expected: false },
	{ showReimbursableSwitch: false, countReimbursable: true, expected: true },
	{ showReimbursableSwitch: false, countReimbursable: false, expected: true }
])('$showReimbursableSwitch, $countReimbursable: $expected', ({ expected, ...preferences }) => {
	expect(countsReimbursable(preferences)).toBe(expected);
});
