import { expect, it } from 'vitest';
import {
	PAGE_SIZE,
	placeOfAdded,
	readSearch,
	readSince,
	readView,
	sinceFilter,
	sinceValues
} from './transaction-filters.ts';

const TODAY = '2027-01-05';
const params = (search: string) => new URLSearchParams(search);
const read = (search: string) => readSearch(params(search));

it.each([
	['', 'recent'],
	['since=2026-10', 'recent'],
	['edit=4', 'recent'],
	['view=recent&since=2026-10', 'recent'],
	['view=todo', 'todo'],
	['view=search', 'search'],
	['view=nonsense', 'recent'],
	// Links from the month page
	['month=2027-01&category=4', 'search'],
	['from=2027-01-05', 'search']
])('“%s” opens %s', (search, view) => {
	expect(readView(params(search))).toBe(view);
});

it('Recent starts with last month, or an earlier one', () => {
	expect(readSince(params(''), TODAY)).toBe('2026-12');
	expect(readSince(params('since=2026-08'), TODAY)).toBe('2026-08');
	expect(readSince(params('since=2027-01'), TODAY)).toBe('2026-12');
	expect(readSince(params('since=2026-13'), TODAY)).toBe('2026-12');
	expect(sinceFilter('2026-08')).toEqual({ from: '2026-08-01' });
});

it('shows an added transaction where it is listed', () => {
	expect(placeOfAdded('2027-01-05', 7, TODAY)).toBe('/transactions#t7');
	expect(placeOfAdded('2026-12-01', 7, TODAY)).toBe('/transactions#t7');
	expect(placeOfAdded('2028-01-01', 7, TODAY)).toBe('/transactions#t7');
	expect(placeOfAdded('2026-11-30', 7, TODAY)).toBe('/transactions?view=search&month=2026-11#t7');
	expect(placeOfAdded('2027-01-05', 7, TODAY, 'match')).toBe('/transactions?match=7');
	expect(placeOfAdded('2026-11-30', 7, TODAY, 'repaid')).toBe(
		'/transactions?view=search&month=2026-11&repaid=7'
	);
});

it('searches everything, newest first, when nothing is chosen', () => {
	const { values, errors, filters, limit, search } = read('view=search');
	expect(values).toMatchObject({ month: 'all', sort: 'newest', q: '', pending: '' });
	expect(filters).toEqual({
		month: null,
		from: null,
		to: null,
		accountIds: [],
		categoryIds: [],
		text: '',
		minCents: null,
		maxCents: null,
		pending: null,
		reimbursed: null,
		flags: [],
		addedByIds: [],
		description: '',
		notes: '',
		sort: 'newest'
	});
	expect(errors).toEqual({});
	expect(limit).toBe(PAGE_SIZE);
	expect(search).toBe('view=search');
});

it('reads every filter and keeps them in links', () => {
	const chosen =
		'month=2027-01&sort=oldest&account=3&category=5&q=a%26b&min=10&max=%2420.50&pending=yes&reimbursed=no';
	const result = read(`${chosen}&show=400&edit=9`);
	expect(result.filters).toEqual({
		month: { year: 2027, month: 1 },
		from: null,
		to: null,
		accountIds: [3],
		categoryIds: [5],
		text: 'a&b',
		minCents: 10_00,
		maxCents: 20_50,
		pending: true,
		reimbursed: false,
		flags: [],
		addedByIds: [],
		description: '',
		notes: '',
		sort: 'oldest'
	});
	expect(result.limit).toBe(400);
	expect(result.filterSearch).toBe(`view=search&${chosen}`);
	expect(result.search).toBe(`view=search&${chosen}&show=400`);
});

it('ignores values that make no sense', () => {
	const odd = 'month=2027-13&account=x&category=-1&show=1&sort=up&pending=maybe';
	expect(read(odd)).toEqual(read(''));
});

it('reads a range of dates, open at either end, in place of the month', () => {
	const { filters, values, filterSearch } = read('month=2027-01&from=2026-12-15&to=2027-01-15');
	expect(filters).toMatchObject({ month: null, from: '2026-12-15', to: '2027-01-15' });
	expect(values.month).toBe('all');
	expect(filterSearch).toBe('view=search&from=2026-12-15&to=2027-01-15');
	expect(read('from=2027-01-01').filters).toMatchObject({ from: '2027-01-01', to: null });
	expect(read('to=2027-01-01').filters).toMatchObject({ from: null, to: '2027-01-01' });
});

it('says when a date can’t be used', () => {
	const { errors, filters, values } = read('from=0027-01-05&to=2027-02-30');
	expect(errors).toEqual({ from: 'Enter a real date.', to: 'Enter a real date.' });
	expect(filters).toMatchObject({ from: null, to: null });
	expect(values.from).toBe('0027-01-05');
	expect(read('from=2027-01-02&to=2027-01-01').errors.to).toMatch('before the first');
	expect(read('from=2027-01-01&to=2027-01-01').errors).toEqual({});
});

it('says when an amount can’t be used', () => {
	const { errors, values } = read('min=abc&max=-5');
	expect(errors.min).toMatch('Enter an amount');
	expect(errors.max).toMatch('Enter an amount');
	expect(values.min).toBe('abc');
	expect(read('min=20&max=10').errors.max).toMatch('less than');
	expect(read('min=10&max=10').errors).toEqual({});
});

it('reads several values in one field, each once', () => {
	const { filters, values, filterSearch } = read(
		'category=5,3,5,x&account=2&by=1,4&flags=back,pending,odd&sort=largest&description=tea&notes=gift'
	);
	expect(filters).toMatchObject({
		categoryIds: [5, 3],
		accountIds: [2],
		addedByIds: [1, 4],
		flags: ['pending', 'back'],
		description: 'tea',
		notes: 'gift',
		sort: 'largest'
	});
	expect(values.category).toBe('5,3');
	expect(read(filterSearch).filters).toEqual(filters);
});

it('has filters that show the same as Recent', () => {
	expect(sinceValues('2026-12')).toMatchObject({ from: '2026-12-01', month: 'all' });
});
