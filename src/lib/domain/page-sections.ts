/** The cards on the month page, in the order used until someone chooses their own. */
export const PAGE_SECTIONS = ['overview', 'expenses', 'income', 'other', 'accounts'] as const;

export type PageSection = (typeof PAGE_SECTIONS)[number];

export const SECTION_TITLES: Record<PageSection, string> = {
	overview: 'Overview',
	expenses: 'Expenses',
	income: 'Income',
	other: 'Other',
	accounts: 'Accounts'
};

/** The cards on the year page, in the order used until someone chooses their own. */
export const YEAR_SECTIONS = ['toDate', 'chart', 'expenses', 'income', 'other', 'monthly'] as const;

export type YearSection = (typeof YEAR_SECTIONS)[number];

export const YEAR_SECTION_TITLES: Record<YearSection, string> = {
	toDate: 'Year to date',
	chart: 'Income and expenses',
	expenses: 'Expenses',
	income: 'Income',
	other: 'Other',
	monthly: 'Monthly summary'
};

/** What a year card is called in a form that also has the month's, because some share a name. */
export const yearFieldName = (section: YearSection) => `year-${section}`;
