import {
	addMonths,
	monthBounds,
	monthOf,
	monthText,
	parseDate,
	parseMonth
} from '../domain/dates.ts';
import { parseDollars } from '../domain/money.ts';
import {
	ALL_MONTHS,
	FLAG_FILTERS,
	NO_FILTERS,
	SEARCH_FIELDS,
	searchOf,
	SORTS,
	type FlagFilter,
	type SearchValues,
	type Sort
} from '../transaction-search.ts';
import { readId } from './form-data.ts';
import { isAllowedDate, type TransactionFilters } from './services/transactions.ts';

export const PAGE_SIZE = 200;

export type TransactionView = 'recent' | 'todo' | 'search';

/** Which part of the Transactions page an address opens. One with filters is a search. */
export function readView(params: URLSearchParams): TransactionView {
	const view = params.get('view');
	if (view === 'recent' || view === 'todo' || view === 'search') return view;
	return SEARCH_FIELDS.some((name) => params.has(name)) ? 'search' : 'recent';
}

/** The first month that Recent shows: last month, or an earlier one that was asked for. */
export function readSince(params: URLSearchParams, today: string): string {
	const usual = monthText(addMonths(parseDate(today), -1));
	const wanted = params.get('since') ?? '';
	return parseMonth(wanted) && wanted < usual ? wanted : usual;
}

/**
 * Where to show a transaction that was just added: in Recent if its month is there, or in Search.
 * `question` is what to ask there: whether it is the expected one it looks like (`match`), or which
 * expense it paid back (`repaid`). The page then opens at its top, where the question is, rather
 * than at the transaction.
 */
export function placeOfAdded(
	date: string,
	id: number,
	today: string,
	question: 'match' | 'repaid' | null = null
): string {
	const month = monthOf(date);
	const isRecent = month >= readSince(new URLSearchParams(), today);
	const params = new URLSearchParams(isRecent ? {} : { view: 'search', month });
	if (question) params.set(question, String(id));
	return `/transactions${params.size > 0 ? `?${params}` : ''}${question ? '' : `#t${id}`}`;
}

export function sinceFilter(since: string): TransactionFilters {
	const month = parseMonth(since);
	return month ? { from: monthBounds(month).first } : {};
}

const yesOrNo = (text: string | null) => (text === 'yes' || text === 'no' ? text : '');
const asBoolean = (text: string) => (text === '' ? null : text === 'yes');

/** The filters that show the same as Recent, for the desktop table. */
export function sinceValues(since: string): SearchValues {
	return { ...NO_FILTERS, from: sinceFilter(since).from ?? '' };
}

/** The ids in a field that can hold several, each once. */
function readIds(text: string | null): number[] {
	const ids = (text ?? '').split(',').map(readId);
	return [...new Set(ids.filter((id) => id !== null))];
}

/** Reads Search's filters from its address, ignoring anything that makes no sense. */
export function readSearch(params: URLSearchParams) {
	const typed = (name: string) => (params.get(name) ?? '').trim();
	const from = typed('from');
	const to = typed('to');
	// Dates replace the month, which would otherwise hide part of the range
	const month = from || to ? null : parseMonth(typed('month'));
	const accountIds = readIds(params.get('account'));
	const categoryIds = readIds(params.get('category'));
	const addedByIds = readIds(params.get('by'));
	const wantedFlags = typed('flags').split(',');
	const flags = (Object.keys(FLAG_FILTERS) as FlagFilter[]).filter((f) => wantedFlags.includes(f));
	const sort = (Object.hasOwn(SORTS, typed('sort')) ? typed('sort') : 'newest') as Sort;
	const limit = Math.max(PAGE_SIZE, readId(params.get('show')) ?? 0);

	const values: SearchValues = {
		month: month ? typed('month') : ALL_MONTHS,
		sort,
		account: accountIds.join(','),
		category: categoryIds.join(','),
		q: typed('q'),
		from,
		to,
		min: typed('min'),
		max: typed('max'),
		pending: yesOrNo(params.get('pending')),
		reimbursed: yesOrNo(params.get('reimbursed')),
		flags: flags.join(','),
		by: addedByIds.join(','),
		description: typed('description'),
		notes: typed('notes')
	};

	const minCents = parseDollars(values.min);
	const maxCents = parseDollars(values.max);
	const fromDate = isAllowedDate(from) ? from : null;
	const toDate = isAllowedDate(to) ? to : null;
	// Ignoring an amount or date that can't be read, without saying so, would look like a wrong result
	const wrong = 'Enter an amount, such as 25 or 25.50.';
	const errors: { from?: string; to?: string; min?: string; max?: string } = {};
	if (from && !fromDate) errors.from = 'Enter a real date.';
	if (to && !toDate) errors.to = 'Enter a real date.';
	if (fromDate && toDate && fromDate > toDate) errors.to = 'This is before the first date.';
	if (values.min && minCents === null) errors.min = wrong;
	if (values.max && maxCents === null) errors.max = wrong;
	if (minCents !== null && maxCents !== null && minCents > maxCents) {
		errors.max = 'This is less than the smallest amount.';
	}

	const filterSearch = searchOf(values);
	const search = limit > PAGE_SIZE ? `${filterSearch}&show=${limit}` : filterSearch;

	const filters: TransactionFilters = {
		month,
		from: fromDate,
		to: toDate,
		accountIds,
		categoryIds,
		text: values.q,
		minCents,
		maxCents,
		pending: asBoolean(values.pending),
		reimbursed: asBoolean(values.reimbursed),
		flags,
		addedByIds,
		description: values.description,
		notes: values.notes,
		sort
	};
	return { values, errors, filters, limit, filterSearch, search };
}
