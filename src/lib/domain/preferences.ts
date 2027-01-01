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

/** What each person can show or hide, as switches in Display. All of them start on. */
export const SHOW_SWITCHES = {
	showCharts: {
		label: 'Charts',
		help: 'The spending pie chart on the month page, and the Income and expenses chart on the year page. Overview has both.'
	},
	showExtraStats: {
		label: 'Additional stats',
		help: 'Percentages of income on the month page. On the year page, how much of the year has passed and how much of its plan is used. Overview has all of them.'
	},
	showRearrange: {
		label: 'Rearrange button',
		help: 'On the month and year pages, and Overview. Hiding it keeps the order you chose.'
	},
	showReimbursableSwitch: {
		label: 'Count Reimbursable switch',
		help: 'Under Reimbursable on the month page and Overview. When hidden, Reimbursable always counts in the surplus.'
	},
	showAddedBy: {
		label: 'Added by',
		help: 'The name of the person who entered each transaction, on the Transactions page.'
	}
} as const;

export type ShowSwitch = keyof typeof SHOW_SWITCHES;
export const SHOW_SWITCH_NAMES = Object.keys(SHOW_SWITCHES) as ShowSwitch[];
export type ExpenseFigure = keyof typeof EXPENSE_FIGURES;
export type Theme = keyof typeof THEMES;
export type HomeScreen = keyof typeof HOME_SCREENS;

/** How one person wants the app to look and open. */
export interface Preferences extends Record<ShowSwitch, boolean> {
	theme: Theme;
	homeScreen: HomeScreen;
	expenseFigure: ExpenseFigure;
	/** The month page's switch, which can be hidden. Read `countsReimbursable` instead. */
	countReimbursable: boolean;
	/** Shows expected transactions in To-Do and beside the real figures. */
	showExpected: boolean;
}

export const DEFAULT_PREFERENCES: Preferences = {
	theme: 'system',
	homeScreen: 'month',
	expenseFigure: 'left',
	showCharts: true,
	showExtraStats: true,
	showRearrange: true,
	showReimbursableSwitch: true,
	showAddedBy: true,
	countReimbursable: true,
	showExpected: false
};

/**
 * Whether Reimbursable counts in this person's surplus. While the switch is hidden it always
 * does, so that a switch they can't see never changes a figure.
 */
export function countsReimbursable(
	preferences: Pick<Preferences, 'showReimbursableSwitch' | 'countReimbursable'>
): boolean {
	return !preferences.showReimbursableSwitch || preferences.countReimbursable;
}
