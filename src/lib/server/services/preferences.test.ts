import { beforeEach, expect, it } from 'vitest';
import {
	countsReimbursable,
	DEFAULT_PREFERENCES,
	SHOW_SWITCH_NAMES
} from '../../domain/preferences.ts';
import { users } from '../db/schema.ts';
import { useTestDatabase } from '../test-db.ts';
import { listOpenSections, listOpenYearSections } from './page-sections.ts';
import {
	getPreferences,
	saveCountReimbursable,
	saveDisplay,
	saveQuickSwitch,
	type DisplayInput
} from './preferences.ts';

const context = useTestDatabase();
let alex: number;
let sam: number;

beforeEach(() => {
	[alex, sam] = ['alex', 'sam'].map(
		(username) =>
			context.db
				.insert(users)
				.values({ username, displayName: username, passwordHash: 'unused' })
				.returning({ id: users.id })
				.get().id
	);
});

const CHOSEN: DisplayInput = {
	theme: 'dark',
	homeScreen: 'transactions',
	expenseFigure: 'used',
	showCharts: false,
	showExtraStats: true,
	showRearrange: false,
	showReimbursableSwitch: true,
	showAddedBy: false,
	openSections: ['income'],
	openYearSections: ['chart', 'monthly']
};

it("saves one person's choices, and changes them again", () => {
	expect(getPreferences(context.db, alex)).toEqual(DEFAULT_PREFERENCES);
	expect(saveDisplay(context.db, alex, CHOSEN)).toBe(true);
	expect(getPreferences(context.db, alex)).toEqual({
		theme: 'dark',
		homeScreen: 'transactions',
		expenseFigure: 'used',
		showCharts: false,
		showExtraStats: true,
		showRearrange: false,
		showReimbursableSwitch: true,
		showAddedBy: false,
		countReimbursable: true,
		showExpected: false
	});
	expect(listOpenSections(context.db, alex)).toEqual(['income']);
	expect(listOpenYearSections(context.db, alex)).toEqual(['chart', 'monthly']);
	expect(getPreferences(context.db, sam)).toEqual(DEFAULT_PREFERENCES);

	expect(saveDisplay(context.db, alex, { ...CHOSEN, theme: 'light' })).toBe(true);
	expect(getPreferences(context.db, alex).theme).toBe('light');
});

it.each(SHOW_SWITCH_NAMES)('saves %s by itself', (name) => {
	const others = Object.fromEntries(SHOW_SWITCH_NAMES.map((n) => [n, n !== name]));
	saveDisplay(context.db, alex, { ...CHOSEN, ...others });
	expect(getPreferences(context.db, alex)).toMatchObject(others);
});

it('saves whether Reimbursable counts without changing the display, and the other way round', () => {
	saveCountReimbursable(context.db, alex, false);
	expect(getPreferences(context.db, alex)).toEqual({
		...DEFAULT_PREFERENCES,
		countReimbursable: false,
		showExpected: false
	});
	expect(getPreferences(context.db, sam)).toEqual(DEFAULT_PREFERENCES);

	saveDisplay(context.db, alex, CHOSEN);
	expect(getPreferences(context.db, alex)).toMatchObject({
		theme: 'dark',
		countReimbursable: false,
		showExpected: false
	});
	saveCountReimbursable(context.db, alex, true);
	expect(getPreferences(context.db, alex)).toMatchObject({
		theme: 'dark',
		countReimbursable: true,
		showExpected: false
	});
});

it('shows the phone’s switch again when Reimbursable stops counting, and not otherwise', () => {
	saveDisplay(context.db, alex, { ...CHOSEN, showReimbursableSwitch: false });
	saveCountReimbursable(context.db, alex, true);
	expect(getPreferences(context.db, alex).showReimbursableSwitch).toBe(false);
	saveCountReimbursable(context.db, alex, false);
	const saved = getPreferences(context.db, alex);
	expect(saved.showReimbursableSwitch).toBe(true);
	expect(countsReimbursable(saved)).toBe(false);
});

it('saves one quick switch without changing anything else', () => {
	expect(saveQuickSwitch(context.db, sam, 'showCharts', false)).toBe(true);
	expect(getPreferences(context.db, sam)).toEqual({ ...DEFAULT_PREFERENCES, showCharts: false });
	saveDisplay(context.db, alex, CHOSEN);
	const before = getPreferences(context.db, alex);
	expect(saveQuickSwitch(context.db, alex, 'showAddedBy', !before.showAddedBy)).toBe(true);
	expect(getPreferences(context.db, alex)).toEqual({
		...before,
		showAddedBy: !before.showAddedBy
	});
	for (const name of ['', 'theme', 'showRearrange', 'toString']) {
		expect(saveQuickSwitch(context.db, alex, name, true)).toBe(false);
	}
});

it.each([
	{ theme: 'blue' },
	{ theme: 'toString' },
	{ homeScreen: 'settings' },
	{ expenseFigure: 'toString' },
	{ openSections: ['settings'] },
	{ openYearSections: ['overview'] }
])('refuses %j and changes nothing', (changes) => {
	expect(saveDisplay(context.db, alex, { ...CHOSEN, ...changes })).toBe(false);
	expect(getPreferences(context.db, alex)).toEqual(DEFAULT_PREFERENCES);
	expect(listOpenSections(context.db, alex)).toHaveLength(5);
	expect(listOpenYearSections(context.db, alex)).toHaveLength(6);
});
