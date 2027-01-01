import {
	and,
	asc,
	count,
	desc,
	eq,
	gt,
	gte,
	inArray,
	lt,
	lte,
	not,
	or,
	sql,
	type SQL
} from 'drizzle-orm';
import { alias, type AnySQLiteColumn } from 'drizzle-orm/sqlite-core';
import { monthBounds, parseDate, type YearMonth } from '../../domain/dates.ts';
import {
	canBeReimbursed,
	canMoveBetween,
	canUseAccount,
	findRepaid,
	inAndOut,
	isReimbursable,
	movesMoney
} from '../../domain/transactions.ts';
import type { FlagFilter, Sort } from '../../transaction-search.ts';
import type { Db } from '../db/connection.ts';
import { accounts, categories, transactions, users } from '../db/schema.ts';

export const MAX_DESCRIPTION_LENGTH = 200;
export const MAX_NOTES_LENGTH = 2000;
const MAX_AMOUNT_CENTS = 10_000_000_00;
const FIRST_YEAR = 2000;

/** What a form has to supply. Null means missing, or not readable as that type. */
export interface TransactionInput {
	date: string;
	/** Positive in the category's normal direction; negative means money back. */
	amountCents: number | null;
	description: string;
	categoryId: number | null;
	accountId: number | null;
	toAccountId: number | null;
	notes: string | null;
	reimbursed: boolean;
	/** Any transaction can be pending. */
	pending: boolean;
}

export type TransactionErrors = Partial<Record<keyof TransactionInput, string>>;

export type SaveResult =
	| { ok: true; id: number }
	| { ok: false; reason: 'invalid'; errors: TransactionErrors }
	| { ok: false; reason: 'not_found' };

type ValidTransaction = Omit<TransactionInput, 'amountCents' | 'categoryId' | 'accountId'> & {
	amountCents: number;
	categoryId: number;
	accountId: number;
};

type StoredTransaction = typeof transactions.$inferSelect;

/**
 * Applies the transaction rules in architecture.md section 4. `stored` is the transaction being
 * edited: it may keep a category or account that has been archived since, but not move to one.
 */
export function validateTransaction(
	db: Db,
	input: TransactionInput,
	stored?: StoredTransaction
): { ok: true; values: ValidTransaction } | { ok: false; errors: TransactionErrors } {
	const errors: TransactionErrors = {};
	const { amountCents, categoryId, accountId, toAccountId, reimbursed, pending } = input;
	const description = input.description.trim().replace(/\s+/g, ' ');
	const notes = input.notes?.trim() || null;

	if (!isAllowedDate(input.date)) errors.date = 'Enter a real date.';

	if (amountCents === null || !Number.isSafeInteger(amountCents)) {
		errors.amountCents = 'Enter an amount such as 12.50, without a minus sign.';
	} else if (amountCents === 0) {
		errors.amountCents = 'Enter an amount above zero.';
	} else if (Math.abs(amountCents) > MAX_AMOUNT_CENTS) {
		errors.amountCents = 'That amount is too large.';
	}

	if (!description) errors.description = 'Enter a description.';
	else if (description.length > MAX_DESCRIPTION_LENGTH) {
		errors.description = `Keep the description under ${MAX_DESCRIPTION_LENGTH} characters.`;
	}
	if (notes && notes.length > MAX_NOTES_LENGTH) {
		errors.notes = `Keep the notes under ${MAX_NOTES_LENGTH} characters.`;
	}

	const storedAccounts = [stored?.accountId, stored?.toAccountId];
	const findUsableAccount = (id: number | null) => {
		if (id === null) return undefined;
		const account = db.select().from(accounts).where(eq(accounts.id, id)).get();
		return account && (account.active || storedAccounts.includes(id)) ? account : undefined;
	};
	const from = findUsableAccount(accountId);
	const to = findUsableAccount(toAccountId);
	if (!from) errors.accountId = 'Choose an account.';

	const category =
		categoryId === null
			? undefined
			: db.select().from(categories).where(eq(categories.id, categoryId)).get();
	if (!category || !(category.active || category.id === stored?.categoryId)) {
		errors.categoryId = 'Choose a category.';
	} else {
		const { name, kind } = category;
		if (from && !canUseAccount(kind, from.type)) {
			errors.accountId = `${name} can't use an external account.`;
		}
		if (movesMoney(kind)) {
			if (!to) {
				errors.toAccountId = 'Choose the account the money goes to.';
			} else if (toAccountId === accountId) {
				errors.toAccountId = 'Choose two different accounts.';
			} else if (!canUseAccount(kind, to.type)) {
				errors.toAccountId = `${name} can't use an external account.`;
			} else if (from && !errors.accountId && !canMoveBetween(kind, from, to)) {
				errors.toAccountId =
					kind === 'saving'
						? `${name} needs one external account and one of your own.`
						: 'At least one of the accounts must be your own.';
			}
			if (amountCents !== null && amountCents < 0) {
				errors.amountCents = `${name} can't be money back. Swap the two accounts instead.`;
			}
		} else if (toAccountId !== null) {
			errors.toAccountId = `${name} doesn't go to another account.`;
		}
	}

	if (category && reimbursed) {
		if (!isReimbursable(category)) {
			errors.reimbursed = `${category.name} isn't a reimbursable category.`;
		} else if (amountCents !== null && amountCents < 0) {
			errors.reimbursed = 'Tick the original expense, not the repayment.';
		}
	}

	if (
		Object.keys(errors).length > 0 ||
		amountCents === null ||
		categoryId === null ||
		accountId === null
	) {
		return { ok: false, errors };
	}
	return {
		ok: true,
		values: {
			date: input.date,
			amountCents,
			description,
			categoryId,
			accountId,
			toAccountId,
			notes,
			reimbursed,
			pending
		}
	};
}

/** Whether it is a real date, and not one from a mistyped year such as 0027. */
export function isAllowedDate(date: string): boolean {
	try {
		return parseDate(date).year >= FIRST_YEAR;
	} catch {
		return false;
	}
}

export function createTransaction(db: Db, input: TransactionInput, createdBy: number): SaveResult {
	const checked = validateTransaction(db, input);
	if (!checked.ok) return { ok: false, reason: 'invalid', errors: checked.errors };
	const { id } = db
		.insert(transactions)
		.values({ ...checked.values, createdBy })
		.returning({ id: transactions.id })
		.get();
	return { ok: true, id };
}

/** Either user can edit any transaction. Who entered it, and where it came from, never change. */
export function updateTransaction(db: Db, id: number, input: TransactionInput): SaveResult {
	const stored = db.select().from(transactions).where(eq(transactions.id, id)).get();
	if (!stored) return { ok: false, reason: 'not_found' };
	const checked = validateTransaction(db, input, stored);
	if (!checked.ok) return { ok: false, reason: 'invalid', errors: checked.errors };
	db.update(transactions).set(checked.values).where(eq(transactions.id, id)).run();
	return { ok: true, id };
}

/** Returns false if it was already gone. */
export function deleteTransaction(db: Db, id: number): boolean {
	return db.delete(transactions).where(eq(transactions.id, id)).run().changes > 0;
}

/** The ticks a transaction can have, which are only reminders. */
export const FLAGS = ['pending', 'reimbursed'] as const;
export type Flag = (typeof FLAGS)[number];

/**
 * Changes one tick and nothing else. Returns the description, or null, changing nothing, if the
 * transaction is gone or can't be reimbursed.
 */
export function setFlag(db: Db, id: number, flag: Flag, isOn: boolean): string | null {
	return db.transaction(
		(tx) => {
			const found = tx
				.select({
					description: transactions.description,
					amountCents: transactions.amountCents,
					kind: categories.kind,
					countsTowardTotals: categories.countsTowardTotals
				})
				.from(transactions)
				.innerJoin(categories, eq(categories.id, transactions.categoryId))
				.where(eq(transactions.id, id))
				.get();
			if (!found) return null;
			if (flag === 'reimbursed' && isOn && !canBeReimbursed(found, found.amountCents)) return null;
			tx.update(transactions)
				.set({ [flag]: isOn })
				.where(eq(transactions.id, id))
				.run();
			return found.description;
		},
		{ behavior: 'immediate' }
	);
}

export interface TransactionFilters {
	month?: YearMonth | null;
	/** The first and last dates to include, as YYYY-MM-DD. */
	from?: string | null;
	to?: string | null;
	/** In any of these, on either side of a transfer. Empty means all, as it does for the others. */
	accountIds?: number[];
	categoryIds?: number[];
	/** Entered by any of these people. */
	addedByIds?: number[];
	/** With any of these. */
	flags?: FlagFilter[];
	/** Looked for in descriptions and notes. */
	text?: string;
	/** Looked for in one of them only. */
	description?: string;
	notes?: string;
	/** The size of the amount, whether money went out or came in. */
	minCents?: number | null;
	maxCents?: number | null;
	pending?: boolean | null;
	/** False finds only costs still to be paid back, not everything without the tick. */
	reimbursed?: boolean | null;
	/** Pending, or a cost still to be paid back. */
	isToDo?: boolean;
	/** Newest first unless it says otherwise. */
	sort?: Sort;
}

const toAccounts = alias(accounts, 'to_accounts');

/**
 * Newest first unless sorted otherwise, with the names needed to show each one, and how many match in
 * total. Without a limit it lists them all.
 */
export function listTransactions(db: Db, filters: TransactionFilters, limit = -1) {
	const where = and(...conditions(db, filters));
	const rows = db
		.select({
			id: transactions.id,
			date: transactions.date,
			amountCents: transactions.amountCents,
			description: transactions.description,
			notes: transactions.notes,
			reimbursed: transactions.reimbursed,
			pending: transactions.pending,
			categoryId: transactions.categoryId,
			categoryName: categories.name,
			kind: categories.kind,
			countsTowardTotals: categories.countsTowardTotals,
			accountId: transactions.accountId,
			accountName: accounts.name,
			accountType: accounts.type,
			toAccountId: transactions.toAccountId,
			toAccountName: toAccounts.name,
			/** Kept even once that person is deleted. */
			addedBy: users.displayName
		})
		.from(transactions)
		.innerJoin(categories, eq(categories.id, transactions.categoryId))
		.innerJoin(accounts, eq(accounts.id, transactions.accountId))
		.innerJoin(users, eq(users.id, transactions.createdBy))
		.leftJoin(toAccounts, eq(toAccounts.id, transactions.toAccountId))
		.where(where)
		.orderBy(...orderOf(filters.sort))
		.limit(limit)
		.all();
	return { rows, total: countTransactions(db, filters) };
}

/** The expenses that a saved transaction may have paid back, oldest first. */
export function findRepaidBy(db: Db, transactionId: number): TransactionRow[] {
	const repayment = db
		.select({
			amountCents: transactions.amountCents,
			categoryId: transactions.categoryId,
			kind: categories.kind,
			countsTowardTotals: categories.countsTowardTotals
		})
		.from(transactions)
		.innerJoin(categories, eq(categories.id, transactions.categoryId))
		.where(eq(transactions.id, transactionId))
		.get();
	if (!repayment) return [];
	const { categoryId } = repayment;
	return findRepaid(
		repayment,
		listTransactions(db, { categoryIds: [categoryId], reimbursed: false }).rows
	);
}

/** How many transactions match. */
export function countTransactions(db: Db, filters: TransactionFilters): number {
	const where = and(...conditions(db, filters));
	return db.select({ total: count() }).from(transactions).where(where).get()?.total ?? 0;
}

export type TransactionRow = ReturnType<typeof listTransactions>['rows'][number];

function conditions(db: Db, filters: TransactionFilters) {
	const { month, from, to, text, description, notes } = filters;
	const { accountIds = [], categoryIds = [], addedByIds = [], flags = [] } = filters;
	const { minCents, maxCents, pending, reimbursed, isToDo } = filters;
	const found: (SQL | undefined)[] = [];
	// The same rule as `canBeReimbursed`
	const isOwed = and(
		inArray(
			transactions.categoryId,
			db
				.select({ id: categories.id })
				.from(categories)
				.where(and(eq(categories.kind, 'expense'), eq(categories.countsTowardTotals, false)))
		),
		gt(transactions.amountCents, 0),
		eq(transactions.reimbursed, false)
	);
	if (isToDo) found.push(or(eq(transactions.pending, true), isOwed));
	if (from) found.push(gte(transactions.date, from));
	if (to) found.push(lte(transactions.date, to));
	const size = sql`abs(${transactions.amountCents})`;
	if (typeof minCents === 'number') found.push(gte(size, minCents));
	if (typeof maxCents === 'number') found.push(lte(size, maxCents));
	if (typeof pending === 'boolean') found.push(eq(transactions.pending, pending));
	if (typeof reimbursed === 'boolean') {
		found.push(reimbursed ? eq(transactions.reimbursed, true) : isOwed);
	}
	if (month) {
		const { first, last } = monthBounds(month);
		found.push(gte(transactions.date, first), lte(transactions.date, last));
	}
	if (accountIds.length > 0) {
		found.push(
			or(inArray(transactions.accountId, accountIds), inArray(transactions.toAccountId, accountIds))
		);
	}
	if (categoryIds.length > 0) found.push(inArray(transactions.categoryId, categoryIds));
	if (addedByIds.length > 0) found.push(inArray(transactions.createdBy, addedByIds));
	if (flags.length > 0) {
		const isPending = eq(transactions.pending, true);
		const isReimbursed = eq(transactions.reimbursed, true);
		const isBack = lt(transactions.amountCents, 0);
		const tests: Record<FlagFilter, SQL | undefined> = {
			pending: isPending,
			owed: isOwed,
			reimbursed: isReimbursed,
			back: isBack,
			none: not(or(isPending, isReimbursed, isBack)!)
		};
		found.push(or(...flags.map((flag) => tests[flag])));
	}
	if (text) found.push(or(has(transactions.description, text), has(transactions.notes, text)));
	if (description) found.push(has(transactions.description, description));
	if (notes) found.push(has(transactions.notes, notes));
	return found;
}

function has(column: AnySQLiteColumn, text: string): SQL {
	// % and _ are wildcards in LIKE, so escape them to search for the characters themselves
	const pattern = `%${text.replace(/[\\%_]/g, '\\$&')}%`;
	return sql`${column} like ${pattern} escape '\\'`;
}

/** Rows that are equal in the chosen order are newest first. */
function orderOf(sort: Sort = 'newest'): SQL[] {
	const newest = [desc(transactions.date), desc(transactions.id)];
	const size = sql`abs(${transactions.amountCents})`;
	const name = (column: AnySQLiteColumn) => sql`${column} collate nocase`;
	const flagged = sql`(${transactions.pending} or ${transactions.reimbursed} or ${transactions.amountCents} < 0)`;
	// Transactions without notes come last either way
	const noNotes = sql`${transactions.notes} is null`;
	const orders: Record<Sort, SQL[]> = {
		newest: [],
		oldest: [asc(transactions.date), asc(transactions.id)],
		largest: [desc(size)],
		smallest: [asc(size)],
		description: [asc(name(transactions.description))],
		'description-z': [desc(name(transactions.description))],
		category: [asc(name(categories.name))],
		'category-z': [desc(name(categories.name))],
		account: [asc(name(accounts.name))],
		'account-z': [desc(name(accounts.name))],
		flags: [desc(flagged)],
		'flags-last': [asc(flagged)],
		notes: [asc(noNotes), asc(name(transactions.notes))],
		'notes-z': [asc(noNotes), desc(name(transactions.notes))],
		by: [asc(name(users.displayName))],
		'by-z': [desc(name(users.displayName))]
	};
	return [...orders[sort], ...newest];
}

/** What all the transactions that match add up to, however many of them are listed. */
export function totalTransactions(db: Db, filters: TransactionFilters) {
	const rows = db
		.select({
			kind: categories.kind,
			amountCents: transactions.amountCents,
			accountType: accounts.type
		})
		.from(transactions)
		.innerJoin(categories, eq(categories.id, transactions.categoryId))
		.innerJoin(accounts, eq(accounts.id, transactions.accountId))
		.where(and(...conditions(db, filters)))
		.all();
	return inAndOut(rows);
}

/** Everyone who entered a transaction, deleted users included, for the Added by filter. */
export function listPeople(db: Db): { id: number; name: string }[] {
	return db
		.selectDistinct({ id: users.id, name: users.displayName })
		.from(users)
		.innerJoin(transactions, eq(transactions.createdBy, users.id))
		.orderBy(asc(users.displayName), asc(users.id))
		.all();
}

/** The months that have transactions, as YYYY-MM, newest first. */
export function listTransactionMonths(db: Db): string[] {
	const month = sql<string>`substr(${transactions.date}, 1, 7)`;
	return db
		.selectDistinct({ month })
		.from(transactions)
		.orderBy(desc(month))
		.all()
		.map((row) => row.month);
}

/**
 * Descriptions used before, most recently entered first, each with the category it last had.
 * Descriptions that differ only in case count as one.
 */
export function suggestDescriptions(db: Db, limit = 500) {
	// With max(), SQLite takes the other columns from the row that has the highest id
	const lastId = sql<number>`max(${transactions.id})`;
	return db
		.select({
			description: transactions.description,
			categoryId: transactions.categoryId,
			lastId
		})
		.from(transactions)
		.groupBy(sql`${transactions.description} collate nocase`)
		.orderBy(desc(lastId))
		.limit(limit)
		.all()
		.map(({ description, categoryId }) => ({ description, categoryId }));
}

export type DescriptionSuggestion = ReturnType<typeof suggestDescriptions>[number];
