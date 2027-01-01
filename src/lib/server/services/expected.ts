import { and, asc, desc, eq, isNull } from 'drizzle-orm';
import { alias } from 'drizzle-orm/sqlite-core';
import {
	addDays,
	compareMonths,
	monthBounds,
	parseDate,
	type YearMonth
} from '../../domain/dates.ts';
import {
	datesOf,
	findMatch,
	FREQUENCIES,
	MATCH_DAYS,
	nextDate,
	openOccurrences,
	otherDay,
	type Expected,
	type Frequency,
	type Occurrence
} from '../../domain/expected.ts';
import type { MonthSummary } from '../../domain/month.ts';
import type { MonthStart } from '../../domain/running-total.ts';
import type { YearSummary } from '../../domain/year.ts';
import type { Db } from '../db/connection.ts';
import {
	accounts,
	categories,
	expectedOutcomes,
	expectedTransactions,
	transactions
} from '../db/schema.ts';
import { getMonthSummary } from './month.ts';
import { getMonthStart } from './running-total.ts';
import {
	createTransaction,
	isAllowedDate,
	validateTransaction,
	type SaveResult,
	type TransactionInput
} from './transactions.ts';
import { getYearSummary } from './year.ts';

/** How long ago the next date of a new or changed schedule can be. */
const MAX_DAYS_AGO = 31;

/** What the settings form supplies. Null means missing, or not readable as that type. */
export interface ExpectedInput {
	description: string;
	amountCents: number | null;
	categoryId: number | null;
	accountId: number | null;
	toAccountId: number | null;
	frequency: string;
	nextDate: string;
	/** The other day of the month, when it repeats twice a month. */
	otherDay: number | null;
	/** Empty when it goes on. */
	endDate: string;
}

export type ExpectedErrors = Partial<Record<keyof ExpectedInput, string>>;

export type SaveExpectedResult =
	| { ok: true; id: number; description: string }
	| { ok: false; reason: 'invalid'; errors: ExpectedErrors }
	| { ok: false; reason: 'not_found' };

const toAccounts = alias(accounts, 'to_accounts');

const listItems = (db: Db) =>
	db.select().from(expectedTransactions).orderBy(asc(expectedTransactions.id)).all();

const listOutcomes = (db: Db) =>
	db
		.select({ expectedId: expectedOutcomes.expectedId, date: expectedOutcomes.date })
		.from(expectedOutcomes)
		.all();

/** Every open date up to and including `last`, however long ago, earliest first. */
export function listOpen(db: Db, last: string): Occurrence[] {
	return openOccurrences(listItems(db), listOutcomes(db), last);
}

/** The whole list for its page in Menu, soonest first, with the names to show and the dates discarded. */
export function listExpected(db: Db, today: string) {
	const outcomes = listOutcomes(db);
	const discarded = db
		.select({ expectedId: expectedOutcomes.expectedId, date: expectedOutcomes.date })
		.from(expectedOutcomes)
		.where(isNull(expectedOutcomes.transactionId))
		.orderBy(desc(expectedOutcomes.date))
		.all();
	return db
		.select({
			item: expectedTransactions,
			categoryName: categories.name,
			kind: categories.kind,
			accountName: accounts.name,
			accountType: accounts.type,
			toAccountName: toAccounts.name
		})
		.from(expectedTransactions)
		.innerJoin(categories, eq(categories.id, expectedTransactions.categoryId))
		.innerJoin(accounts, eq(accounts.id, expectedTransactions.accountId))
		.leftJoin(toAccounts, eq(toAccounts.id, expectedTransactions.toAccountId))
		.all()
		.map(({ item, ...names }) => {
			const next = nextDate(item, outcomes, today);
			return {
				...item,
				...names,
				nextDate: next,
				otherDay: next ? otherDay(item, next) : item.secondDay,
				// Only the latest can be put back here, and only while the schedule still has them
				discarded: discarded
					.filter((d) => d.expectedId === item.id && datesOf(item, d.date).includes(d.date))
					.slice(0, 3)
					.map((d) => d.date)
			};
		})
		.sort((a, b) => {
			const [x, y] = [a.nextDate ?? '9999', b.nextDate ?? '9999'];
			return x < y ? -1 : x > y ? 1 : a.id - b.id;
		});
}

export type ExpectedRow = ReturnType<typeof listExpected>[number];

function validate(db: Db, input: ExpectedInput, today: string, stored?: Expected) {
	const errors: ExpectedErrors = {};
	const { frequency, endDate } = input;
	const hasOtherDay = frequency === 'twice_monthly';
	const dayWanted = hasOtherDay ? input.otherDay : null;

	// It will become a transaction, so everything it shares with one follows the same rules
	const checked = validateTransaction(db, {
		...input,
		date: input.nextDate,
		notes: null,
		reimbursed: false,
		pending: false
	});
	if (!checked.ok) {
		const { date, amountCents, description, categoryId, accountId, toAccountId } = checked.errors;
		Object.assign(
			errors,
			Object.fromEntries(
				Object.entries({
					nextDate: date,
					amountCents,
					description,
					categoryId,
					accountId,
					toAccountId
				}).filter(([, message]) => message !== undefined)
			)
		);
	}
	if (!errors.amountCents && input.amountCents !== null && input.amountCents < 0) {
		errors.amountCents = 'Enter an amount above zero.';
	}
	if (!Object.hasOwn(FREQUENCIES, frequency)) errors.frequency = 'Choose how often it repeats.';

	const next = stored ? nextDate(stored, listOutcomes(db), today) : null;
	const isSameSchedule =
		stored !== undefined &&
		next === input.nextDate &&
		stored.frequency === frequency &&
		otherDay(stored, next) === dayWanted;

	if (!errors.nextDate) {
		if (!isSameSchedule && input.nextDate < addDays(today, -MAX_DAYS_AGO)) {
			errors.nextDate = `Choose a date in the last ${MAX_DAYS_AGO} days, or later.`;
		}
		if (hasOtherDay && !errors.frequency) {
			if (dayWanted === null || dayWanted < 1 || dayWanted > 31) {
				errors.otherDay = 'Enter a day from 1 to 31.';
			} else if (dayWanted === parseDate(input.nextDate).day) {
				errors.otherDay = 'Enter a different day from the next date.';
			}
		}
		if (endDate && !isAllowedDate(endDate)) errors.endDate = 'Enter a real date.';
		else if (endDate && endDate < input.nextDate) errors.endDate = 'This is before the next date.';
	}

	if (!checked.ok || Object.keys(errors).length > 0) return { ok: false as const, errors };
	const { description, amountCents, categoryId, accountId, toAccountId } = checked.values;
	return {
		ok: true as const,
		values: {
			description,
			amountCents,
			categoryId,
			accountId,
			toAccountId,
			frequency: frequency as Frequency,
			// Kept as it was when possible: one on the 31st may next fall on February 28
			firstDate: isSameSchedule ? stored.firstDate : input.nextDate,
			secondDay: isSameSchedule ? stored.secondDay : dayWanted,
			endDate: endDate || null
		}
	};
}

export function createExpected(db: Db, input: ExpectedInput, today: string): SaveExpectedResult {
	return db.transaction(
		(tx) => {
			const checked = validate(db, input, today);
			if (!checked.ok) return { ok: false, reason: 'invalid', errors: checked.errors };
			const { id } = tx
				.insert(expectedTransactions)
				.values(checked.values)
				.returning({ id: expectedTransactions.id })
				.get();
			return { ok: true, id, description: checked.values.description };
		},
		{ behavior: 'immediate' }
	);
}

/** Changes it for every open date. Dates already entered or discarded stay as they are. */
export function updateExpected(
	db: Db,
	id: number,
	input: ExpectedInput,
	today: string
): SaveExpectedResult {
	return db.transaction(
		(tx) => {
			const stored = tx
				.select()
				.from(expectedTransactions)
				.where(eq(expectedTransactions.id, id))
				.get();
			if (!stored) return { ok: false, reason: 'not_found' };
			const checked = validate(db, input, today, stored);
			if (!checked.ok) return { ok: false, reason: 'invalid', errors: checked.errors };
			tx.update(expectedTransactions)
				.set(checked.values)
				.where(eq(expectedTransactions.id, id))
				.run();
			return { ok: true, id, description: checked.values.description };
		},
		{ behavior: 'immediate' }
	);
}

/** Transactions already entered from it stay. Returns its description, or null if it was gone. */
export function deleteExpected(db: Db, id: number): string | null {
	const deleted = db
		.delete(expectedTransactions)
		.where(eq(expectedTransactions.id, id))
		.returning({ description: expectedTransactions.description })
		.get();
	return deleted?.description ?? null;
}

/** One open date, or null if it has been dealt with, or its schedule has changed. */
export function findOpen(db: Db, expectedId: number, date: string): Occurrence | null {
	if (!isAllowedDate(date)) return null;
	return listOpen(db, date).find((o) => o.expectedId === expectedId && o.date === date) ?? null;
}

/** The open dates that have arrived, for To-Do, with the names to show. */
export function listWaiting(db: Db, today: string) {
	const items = new Map(listExpected(db, today).map((item) => [item.id, item]));
	return listOpen(db, today).map((occurrence) => {
		const { categoryName, kind, accountName, accountType, toAccountName } = items.get(
			occurrence.expectedId
		)!;
		return { ...occurrence, categoryName, kind, accountName, accountType, toAccountName };
	});
}

export type EnterResult = SaveResult | { ok: false; reason: 'not_open' };

/**
 * Enters an open date as a transaction, either as `input` says or, without it, just as expected.
 * Nothing is saved if someone else dealt with the date first.
 */
export function enterExpected(
	db: Db,
	expectedId: number,
	date: string,
	createdBy: number,
	input?: TransactionInput
): EnterResult {
	return db.transaction(
		(tx) => {
			const open = findOpen(db, expectedId, date);
			if (!open) return { ok: false, reason: 'not_open' };
			const result = createTransaction(
				db,
				input ?? { ...open, notes: null, reimbursed: false, pending: false },
				createdBy
			);
			if (!result.ok) return result;
			tx.insert(expectedOutcomes).values({ expectedId, date, transactionId: result.id }).run();
			return result;
		},
		{ behavior: 'immediate' }
	);
}

/** Skips one open date. Returns its description, or null if it wasn't open. */
export function discardExpected(db: Db, expectedId: number, date: string): string | null {
	return db.transaction(
		(tx) => {
			const open = findOpen(db, expectedId, date);
			if (!open) return null;
			tx.insert(expectedOutcomes).values({ expectedId, date }).run();
			return open.description;
		},
		{ behavior: 'immediate' }
	);
}

/** Opens a discarded date again. Returns false if it wasn't discarded. */
export function restoreExpected(db: Db, expectedId: number, date: string): boolean {
	return (
		db
			.delete(expectedOutcomes)
			.where(
				and(
					eq(expectedOutcomes.expectedId, expectedId),
					eq(expectedOutcomes.date, date),
					isNull(expectedOutcomes.transactionId)
				)
			)
			.run().changes > 0
	);
}

/** The open date that a saved transaction seems to be, unless it already is one. */
export function findExpectedFor(db: Db, transactionId: number): Occurrence | null {
	const transaction = db
		.select()
		.from(transactions)
		.where(eq(transactions.id, transactionId))
		.get();
	const known = db
		.select({ date: expectedOutcomes.date })
		.from(expectedOutcomes)
		.where(eq(expectedOutcomes.transactionId, transactionId))
		.get();
	if (!transaction || known) return null;
	return findMatch(transaction, listOpen(db, addDays(transaction.date, MATCH_DAYS)));
}

/** Marks the date found by `findExpectedFor` as entered. Returns it, or null if there is none now. */
export function markExpected(
	db: Db,
	transactionId: number,
	expectedId: number,
	date: string
): Occurrence | null {
	return db.transaction(
		(tx) => {
			const match = findExpectedFor(db, transactionId);
			// Only the date the person was asked about
			if (match?.expectedId !== expectedId || match.date !== date) return null;
			tx.insert(expectedOutcomes).values({ expectedId, date, transactionId }).run();
			return match;
		},
		{ behavior: 'immediate' }
	);
}

export type ExpectedMonth = {
	/** The month's figures with every open date included. */
	summary: MonthSummary;
	start: MonthStart;
	/** Whether any open date is in this month. */
	hasOpen: boolean;
};

/** The month worked out again with everything still expected, up to its end. */
export function getExpectedMonth(
	db: Db,
	period: YearMonth,
	today: string,
	userId: number
): ExpectedMonth {
	const open = listOpen(db, monthBounds(period).last);
	return {
		summary: getMonthSummary(db, period, today, userId, open),
		start: getMonthStart(db, period, open),
		hasOpen: open.some(({ date }) => compareMonths(parseDate(date), period) === 0)
	};
}

/** The year worked out again with everything still expected in it. */
export function getExpectedYear(
	db: Db,
	year: number,
	today: string,
	userId: number
): { summary: YearSummary; hasOpen: boolean } {
	const open = listOpen(db, `${year}-12-31`).filter(({ date }) => date >= `${year}-01-01`);
	return { summary: getYearSummary(db, year, today, userId, open), hasOpen: open.length > 0 };
}
