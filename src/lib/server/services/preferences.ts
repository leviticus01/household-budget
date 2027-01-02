import { eq } from 'drizzle-orm';
import { YEAR_SECTIONS } from '../../domain/page-sections.ts';
import {
	DEFAULT_PREFERENCES,
	EXPENSE_FIGURES,
	HOME_SCREENS,
	THEMES,
	type ExpenseFigure,
	type HomeScreen,
	type Preferences,
	type ShowSwitch,
	type Theme
} from '../../domain/preferences.ts';
import type { Db } from '../db/connection.ts';
import { userPreferences } from '../db/schema.ts';
import { saveOpenSections, saveOpenYearSections } from './page-sections.ts';

export function getPreferences(db: Db, userId: number): Preferences {
	const saved = db
		.select({
			theme: userPreferences.theme,
			homeScreen: userPreferences.homeScreen,
			expenseFigure: userPreferences.expenseFigure,
			showCharts: userPreferences.showCharts,
			showExtraStats: userPreferences.showExtraStats,
			showRearrange: userPreferences.showRearrange,
			showReimbursableSwitch: userPreferences.showReimbursableSwitch,
			showAddedBy: userPreferences.showAddedBy,
			countReimbursable: userPreferences.countReimbursable,
			showExpected: userPreferences.showExpected
		})
		.from(userPreferences)
		.where(eq(userPreferences.userId, userId))
		.get();
	return saved ?? DEFAULT_PREFERENCES;
}

/**
 * Saves whether Reimbursable counts in the surplus for one person. The desktop's menu always has
 * this switch, but the phone's can be hidden, and then it always counts. Leaving it out shows the
 * phone's switch again, so that both have the same surplus and say why.
 */
export function saveCountReimbursable(db: Db, userId: number, countReimbursable: boolean): void {
	const set = countReimbursable
		? { countReimbursable }
		: { countReimbursable, showReimbursableSwitch: true };
	db.insert(userPreferences)
		.values({ ...DEFAULT_PREFERENCES, userId, ...set })
		.onConflictDoUpdate({ target: userPreferences.userId, set })
		.run();
}

/** What the desktop's menu can show or hide without opening Display. */
const QUICK_SWITCHES = ['showCharts', 'showExtraStats', 'showAddedBy'] as const;

/** Saves one of those switches. Returns false for any other. */
export function saveQuickSwitch(db: Db, userId: number, name: string, isOn: boolean): boolean {
	const found = QUICK_SWITCHES.find((quick) => quick === name);
	if (!found) return false;
	const set = { [found]: isOn };
	db.insert(userPreferences)
		.values({ ...DEFAULT_PREFERENCES, userId, ...set })
		.onConflictDoUpdate({ target: userPreferences.userId, set })
		.run();
	return true;
}

/** Saves whether one person sees expected transactions. */
export function saveShowExpected(db: Db, userId: number, showExpected: boolean): void {
	db.insert(userPreferences)
		.values({ ...DEFAULT_PREFERENCES, userId, showExpected })
		.onConflictDoUpdate({ target: userPreferences.userId, set: { showExpected } })
		.run();
}

/** What the display form supplies. */
export interface DisplayInput extends Record<ShowSwitch, boolean> {
	theme: string;
	homeScreen: string;
	expenseFigure: string;
	/** The month page's cards that start open. */
	openSections: readonly string[];
	/** The year page's cards that start open. */
	openYearSections: readonly string[];
}

/** Saves how the app looks for one person. Returns false, changing nothing, for an unknown choice. */
export function saveDisplay(db: Db, userId: number, input: DisplayInput): boolean {
	const { theme, homeScreen, expenseFigure, openSections, openYearSections } = input;
	if (
		!Object.hasOwn(THEMES, theme) ||
		!Object.hasOwn(HOME_SCREENS, homeScreen) ||
		!Object.hasOwn(EXPENSE_FIGURES, expenseFigure) ||
		// Checked here so that the month's cards aren't saved before the year's are refused
		!openYearSections.every((name) => YEAR_SECTIONS.some((section) => section === name))
	) {
		return false;
	}
	const values = {
		theme: theme as Theme,
		homeScreen: homeScreen as HomeScreen,
		expenseFigure: expenseFigure as ExpenseFigure,
		showCharts: input.showCharts,
		showExtraStats: input.showExtraStats,
		showRearrange: input.showRearrange,
		showReimbursableSwitch: input.showReimbursableSwitch,
		showAddedBy: input.showAddedBy
	};
	return db.transaction(
		(tx) => {
			// It changes nothing when it refuses, so nothing needs undoing
			if (!saveOpenSections(db, userId, openSections)) return false;
			saveOpenYearSections(db, userId, openYearSections);
			tx.insert(userPreferences)
				.values({ userId, ...values })
				.onConflictDoUpdate({ target: userPreferences.userId, set: values })
				.run();
			return true;
		},
		{ behavior: 'immediate' }
	);
}
