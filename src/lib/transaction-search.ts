// What Search and the desktop table can filter and sort by, and how an address holds it

/** The orders a list can have. Each falls back to newest first where two rows are equal. */
export const SORTS = {
	newest: 'Newest first',
	oldest: 'Oldest first',
	largest: 'Largest amount first',
	smallest: 'Smallest amount first',
	description: 'Description, A to Z',
	'description-z': 'Description, Z to A',
	category: 'Category, A to Z',
	'category-z': 'Category, Z to A',
	account: 'Account, A to Z',
	'account-z': 'Account, Z to A',
	flags: 'Flagged first',
	'flags-last': 'Flagged last',
	notes: 'Notes, A to Z',
	'notes-z': 'Notes, Z to A',
	by: 'Added by, A to Z',
	'by-z': 'Added by, Z to A'
} as const;
export type Sort = keyof typeof SORTS;

/** What the Flags column can show. Ticking several finds transactions with any of them. */
export const FLAG_FILTERS = {
	pending: 'Pending',
	owed: 'Still owed',
	reimbursed: 'Reimbursed',
	back: 'Money back',
	none: 'No flags'
} as const;
export type FlagFilter = keyof typeof FLAG_FILTERS;

/** The filters as typed or chosen. A field that takes several values holds them with commas. */
export interface SearchValues {
	month: string;
	sort: string;
	account: string;
	category: string;
	q: string;
	from: string;
	to: string;
	min: string;
	max: string;
	pending: string;
	reimbursed: string;
	flags: string;
	by: string;
	description: string;
	notes: string;
}

export const ALL_MONTHS = 'all';

export const NO_FILTERS: Readonly<SearchValues> = {
	month: ALL_MONTHS,
	sort: 'newest',
	account: '',
	category: '',
	q: '',
	from: '',
	to: '',
	min: '',
	max: '',
	pending: '',
	reimbursed: '',
	flags: '',
	by: '',
	description: '',
	notes: ''
};

export const SEARCH_FIELDS = Object.keys(NO_FILTERS) as (keyof SearchValues)[];

/** The same filters as a tidy query string, for links and forms that should keep them. */
export function searchOf(values: SearchValues): string {
	const search = new URLSearchParams({ view: 'search' });
	for (const name of SEARCH_FIELDS) {
		if (values[name] && values[name] !== NO_FILTERS[name]) search.set(name, values[name]);
	}
	return search.toString();
}

/** The values in a field that can hold several. */
export const listIn = (text: string): string[] => (text ? text.split(',') : []);

/** The same field with one value added, or removed if it was there. */
export function toggled(text: string, value: string): string {
	const list = listIn(text);
	return (list.includes(value) ? list.filter((v) => v !== value) : [...list, value]).join(',');
}

interface Named {
	id: number;
	name: string;
}

export interface FilterChip {
	label: string;
	/** What is left without it. */
	without: SearchValues;
}

/** Each filter in use, in words, with the filters that are left when it is removed. */
export function describeFilters(
	values: SearchValues,
	names: {
		months: { value: string; label: string }[];
		categories: Named[];
		accounts: Named[];
		people: Named[];
	},
	formatDate: (date: string) => string
): FilterChip[] {
	const chips: FilterChip[] = [];
	const add = (label: string, ...fields: (keyof SearchValues)[]) =>
		chips.push({
			label,
			without: { ...values, ...Object.fromEntries(fields.map((f) => [f, NO_FILTERS[f]])) }
		});
	const several = (title: string, many: string, text: string, list: Named[]) => {
		const ids = listIn(text);
		if (ids.length > 2) return `${ids.length} ${many}`;
		const found = ids.map((id) => list.find((item) => String(item.id) === id)?.name ?? 'Unknown');
		return `${title}: ${found.join(' or ')}`;
	};
	const { q, from, to, min, max, month } = values;

	if (from && to) add(`${formatDate(from)} to ${formatDate(to)}`, 'from', 'to');
	else if (from) add(`Since ${formatDate(from)}`, 'from');
	else if (to) add(`Until ${formatDate(to)}`, 'to');
	if (month !== ALL_MONTHS) {
		add(names.months.find(({ value }) => value === month)?.label ?? month, 'month');
	}
	const dollars = (text: string) => (text.startsWith('$') ? text : `$${text}`);
	if (min && max) add(`${dollars(min)} to ${dollars(max)}`, 'min', 'max');
	else if (min) add(`At least ${dollars(min)}`, 'min');
	else if (max) add(`At most ${dollars(max)}`, 'max');
	if (q) add(`Text: “${q}”`, 'q');
	if (values.description) add(`Description: “${values.description}”`, 'description');
	if (values.category) {
		add(several('Category', 'categories', values.category, names.categories), 'category');
	}
	if (values.account) {
		add(several('Account', 'accounts', values.account, names.accounts), 'account');
	}
	if (values.flags) {
		const flags = listIn(values.flags).map((flag) => FLAG_FILTERS[flag as FlagFilter]);
		add(flags.join(' or '), 'flags');
	}
	if (values.pending) add(values.pending === 'yes' ? 'Pending' : 'Not pending', 'pending');
	if (values.reimbursed) {
		add(values.reimbursed === 'yes' ? 'Reimbursed' : 'Still owed', 'reimbursed');
	}
	if (values.notes) add(`Notes: “${values.notes}”`, 'notes');
	if (values.by) add(several('Added by', 'people', values.by, names.people), 'by');
	return chips;
}
