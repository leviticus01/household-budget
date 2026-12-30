import { eq } from 'drizzle-orm';
import {
	PAGE_SECTIONS,
	YEAR_SECTIONS,
	type PageSection,
	type YearSection
} from '../../domain/page-sections.ts';
import type { Db } from '../db/connection.ts';
import { pageSections, yearSections } from '../db/schema.ts';

type SavedCard<T extends string> = { section: T; position: number; startsOpen: boolean };

/** One page's cards, and how to read and replace one person's rows for them. */
type Page<T extends string> = {
	all: readonly T[];
	read: (db: Db, userId: number) => SavedCard<T>[];
	replace: (db: Db, userId: number, cards: SavedCard<T>[]) => void;
};

const MONTH_PAGE: Page<PageSection> = {
	all: PAGE_SECTIONS,
	read: (db, userId) => db.select().from(pageSections).where(eq(pageSections.userId, userId)).all(),
	replace: (db, userId, cards) => {
		db.delete(pageSections).where(eq(pageSections.userId, userId)).run();
		db.insert(pageSections)
			.values(cards.map((card) => ({ ...card, userId })))
			.run();
	}
};

const YEAR_PAGE: Page<YearSection> = {
	all: YEAR_SECTIONS,
	read: (db, userId) => db.select().from(yearSections).where(eq(yearSections.userId, userId)).all(),
	replace: (db, userId, cards) => {
		db.delete(yearSections).where(eq(yearSections.userId, userId)).run();
		db.insert(yearSections)
			.values(cards.map((card) => ({ ...card, userId })))
			.run();
	}
};

/** A page's cards in the order this person chose, and whether each starts open. */
function listCards<T extends string>(db: Db, userId: number, page: Page<T>) {
	const saved = new Map(page.read(db, userId).map((card) => [card.section, card]));
	// A card added in a later version has no position yet, and goes last
	const place = (section: T) => saved.get(section)?.position ?? Number.MAX_SAFE_INTEGER;
	return page.all
		.toSorted((a, b) => place(a) - place(b))
		.map((section) => ({ section, startsOpen: saved.get(section)?.startsOpen ?? true }));
}

const listOrder = <T extends string>(db: Db, userId: number, page: Page<T>) =>
	listCards(db, userId, page).map((card) => card.section);

const listOpen = <T extends string>(db: Db, userId: number, page: Page<T>) =>
	listCards(db, userId, page)
		.filter((card) => card.startsOpen)
		.map((card) => card.section);

/** Saves an order, keeping which cards start open. Refuses unless it has every card once. */
function saveOrder<T extends string>(
	db: Db,
	userId: number,
	page: Page<T>,
	wanted: readonly string[]
): boolean {
	const order = wanted.flatMap((name) => page.all.find((section) => section === name) ?? []);
	if (wanted.length !== page.all.length || new Set(order).size !== page.all.length) return false;
	db.transaction(
		() => {
			const open = listOpen(db, userId, page);
			page.replace(
				db,
				userId,
				order.map((section, i) => ({
					section,
					position: i + 1,
					startsOpen: open.includes(section)
				}))
			);
		},
		{ behavior: 'immediate' }
	);
	return true;
}

/** Saves which cards start open, keeping their order. Refuses if any of them isn't a card. */
function saveOpen<T extends string>(
	db: Db,
	userId: number,
	page: Page<T>,
	open: readonly string[]
): boolean {
	if (!open.every((name) => page.all.some((section) => section === name))) return false;
	db.transaction(
		() => {
			const order = listOrder(db, userId, page);
			page.replace(
				db,
				userId,
				order.map((section, i) => ({
					section,
					position: i + 1,
					startsOpen: open.includes(section)
				}))
			);
		},
		{ behavior: 'immediate' }
	);
	return true;
}

/** The month page's cards in the order this person chose. */
export const listPageSections = (db: Db, userId: number) => listOrder(db, userId, MONTH_PAGE);

/** Which of the month page's cards start open for this person. All of them do until they choose. */
export const listOpenSections = (db: Db, userId: number) => listOpen(db, userId, MONTH_PAGE);

/** Saves one person's order. Returns false, changing nothing, unless it has every card once. */
export const orderPageSections = (db: Db, userId: number, wanted: readonly string[]) =>
	saveOrder(db, userId, MONTH_PAGE, wanted);

/**
 * Saves which cards start open for one person; the others start closed. Returns false, changing
 * nothing, if any of them isn't a card.
 */
export const saveOpenSections = (db: Db, userId: number, open: readonly string[]) =>
	saveOpen(db, userId, MONTH_PAGE, open);

/** The year page's cards in the order this person chose. */
export const listYearSections = (db: Db, userId: number) => listOrder(db, userId, YEAR_PAGE);

/** Which of the year page's cards start open for this person. All of them do until they choose. */
export const listOpenYearSections = (db: Db, userId: number) => listOpen(db, userId, YEAR_PAGE);

/** As `orderPageSections`, for the year page. */
export const orderYearSections = (db: Db, userId: number, wanted: readonly string[]) =>
	saveOrder(db, userId, YEAR_PAGE, wanted);

/** As `saveOpenSections`, for the year page. */
export const saveOpenYearSections = (db: Db, userId: number, open: readonly string[]) =>
	saveOpen(db, userId, YEAR_PAGE, open);
