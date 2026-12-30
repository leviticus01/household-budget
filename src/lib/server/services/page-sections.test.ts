import { beforeEach, expect, it } from 'vitest';
import { PAGE_SECTIONS, YEAR_SECTIONS } from '../../domain/page-sections.ts';
import { pageSections, users } from '../db/schema.ts';
import { useTestDatabase } from '../test-db.ts';
import {
	listOpenSections,
	listOpenYearSections,
	listPageSections,
	listYearSections,
	orderPageSections,
	orderYearSections,
	saveOpenSections,
	saveOpenYearSections
} from './page-sections.ts';

const context = useTestDatabase();
const CHOSEN = ['accounts', 'overview', 'other', 'income', 'expenses'];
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

it("changes one person's order and nobody else's", () => {
	expect(orderPageSections(context.db, alex, CHOSEN)).toBe(true);
	expect(listPageSections(context.db, alex)).toEqual(CHOSEN);
	expect(listPageSections(context.db, sam)).toEqual(PAGE_SECTIONS);
	expect(orderPageSections(context.db, alex, PAGE_SECTIONS)).toBe(true);
	expect(listPageSections(context.db, alex)).toEqual(PAGE_SECTIONS);
});

it.each([
	[[]],
	[CHOSEN.slice(1)],
	[[...CHOSEN.slice(1), 'income']],
	[[...CHOSEN.slice(1), 'settings']],
	[[...CHOSEN, 'income']]
])('refuses %j', (wanted) => {
	expect(orderPageSections(context.db, alex, wanted)).toBe(false);
	expect(listPageSections(context.db, alex)).toEqual(PAGE_SECTIONS);
});

it('puts a card without a position last', () => {
	context.db.insert(pageSections).values({ userId: alex, section: 'other', position: 1 }).run();
	expect(listPageSections(context.db, alex)).toEqual([
		'other',
		'overview',
		'expenses',
		'income',
		'accounts'
	]);
});

it('chooses which cards start open for one person, keeping the order', () => {
	expect(listOpenSections(context.db, alex)).toEqual(PAGE_SECTIONS);
	orderPageSections(context.db, alex, CHOSEN);
	expect(saveOpenSections(context.db, alex, ['overview', 'income'])).toBe(true);
	expect(listOpenSections(context.db, alex)).toEqual(['overview', 'income']);
	expect(listPageSections(context.db, alex)).toEqual(CHOSEN);
	expect(listOpenSections(context.db, sam)).toEqual(PAGE_SECTIONS);
});

it('keeps which cards start open when they are reordered', () => {
	saveOpenSections(context.db, alex, ['accounts']);
	expect(listPageSections(context.db, alex)).toEqual(PAGE_SECTIONS);
	orderPageSections(context.db, alex, CHOSEN);
	expect(listOpenSections(context.db, alex)).toEqual(['accounts']);
});

it('can start every card closed, and refuses unknown cards', () => {
	expect(saveOpenSections(context.db, alex, [])).toBe(true);
	expect(listOpenSections(context.db, alex)).toEqual([]);
	expect(saveOpenSections(context.db, alex, ['overview', 'settings'])).toBe(false);
	expect(listOpenSections(context.db, alex)).toEqual([]);
});

it("orders one person's year page, apart from their month page", () => {
	const chosen = YEAR_SECTIONS.toReversed();
	expect(orderYearSections(context.db, alex, chosen)).toBe(true);
	expect(listYearSections(context.db, alex)).toEqual(chosen);
	expect(listYearSections(context.db, sam)).toEqual(YEAR_SECTIONS);
	expect(listPageSections(context.db, alex)).toEqual(PAGE_SECTIONS);

	for (const wanted of [
		[],
		chosen.slice(1),
		[...chosen.slice(1), 'overview'],
		[...chosen, 'income']
	]) {
		expect(orderYearSections(context.db, alex, wanted)).toBe(false);
	}
	expect(listYearSections(context.db, alex)).toEqual(chosen);
});

it("chooses which of the year's cards start open, apart from the month's and from their order", () => {
	const order = YEAR_SECTIONS.toReversed();
	expect(listOpenYearSections(context.db, alex)).toEqual(YEAR_SECTIONS);
	orderYearSections(context.db, alex, order);
	expect(saveOpenYearSections(context.db, alex, ['toDate', 'income'])).toBe(true);
	expect(listOpenYearSections(context.db, alex)).toEqual(['income', 'toDate']);
	expect(listYearSections(context.db, alex)).toEqual(order);
	expect(listOpenSections(context.db, alex)).toEqual(PAGE_SECTIONS);
	expect(listOpenYearSections(context.db, sam)).toEqual(YEAR_SECTIONS);

	orderYearSections(context.db, alex, YEAR_SECTIONS);
	expect(listOpenYearSections(context.db, alex)).toEqual(['toDate', 'income']);
	expect(saveOpenYearSections(context.db, alex, ['toDate', 'overview'])).toBe(false);
	expect(listOpenYearSections(context.db, alex)).toEqual(['toDate', 'income']);
	expect(saveOpenYearSections(context.db, alex, [])).toBe(true);
	expect(listOpenYearSections(context.db, alex)).toEqual([]);
});
