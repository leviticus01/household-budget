export const THEMES = {
	system: 'Same as this device',
	light: 'Light',
	dark: 'Dark'
} as const;

/** The screens that can open first. It is both the setting's choices and where `/` goes. */
export const HOME_SCREENS = {
	month: { title: 'Month', path: '/month' },
	year: { title: 'Year', path: '/year' },
	transactions: { title: 'Transactions', path: '/transactions' }
} as const;

/** The main figure beside each expense, on the month and year pages. */
export const EXPENSE_FIGURES = {
	left: '$ left',
	spent: '$ spent',
	used: '% used'
} as const;

export type ExpenseFigure = keyof typeof EXPENSE_FIGURES;
export type Theme = keyof typeof THEMES;
export type HomeScreen = keyof typeof HOME_SCREENS;

/** How one person wants the app to look and open. */
export interface Preferences {
	theme: Theme;
	homeScreen: HomeScreen;
	expenseFigure: ExpenseFigure;
	/** Shows the extra figures and controls, such as the pie chart and Rearrange. */
	advancedMode: boolean;
	/** The month page's switch, which only advanced mode shows. Read `countsReimbursable` instead. */
	countReimbursable: boolean;
	/** Shows expected transactions in To-Do and beside the real figures. */
	showExpected: boolean;
}

export const DEFAULT_PREFERENCES: Preferences = {
	theme: 'system',
	homeScreen: 'month',
	expenseFigure: 'left',
	advancedMode: true,
	countReimbursable: true,
	showExpected: false
};

/**
 * Whether Reimbursable counts in this person's surplus. Without advanced mode it always does, so
 * that a switch they can't see never changes a figure.
 */
export function countsReimbursable(
	preferences: Pick<Preferences, 'advancedMode' | 'countReimbursable'>
): boolean {
	return !preferences.advancedMode || preferences.countReimbursable;
}
