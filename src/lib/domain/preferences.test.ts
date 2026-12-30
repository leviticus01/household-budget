import { expect, it } from 'vitest';
import { countsReimbursable } from './preferences.ts';

it.each([
	{ advancedMode: true, countReimbursable: true, expected: true },
	{ advancedMode: true, countReimbursable: false, expected: false },
	{ advancedMode: false, countReimbursable: true, expected: true },
	{ advancedMode: false, countReimbursable: false, expected: true }
])('$advancedMode, $countReimbursable: $expected', ({ expected, ...preferences }) => {
	expect(countsReimbursable(preferences)).toBe(expected);
});
