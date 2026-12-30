import { asc, between, eq, max, or } from 'drizzle-orm';
import { ACCOUNT_TYPES, moneyInAndOut, typeChoices } from '../../domain/accounts.ts';
import { monthBounds, type YearMonth } from '../../domain/dates.ts';
import type { AccountType } from '../../domain/types.ts';
import type { Db } from '../db/connection.ts';
import { accounts, transactions } from '../db/schema.ts';
import { listCategories } from './categories.ts';
import { isExpectedToUse } from './expected-use.ts';
import { cleanText, lengthProblem, nameProblem } from './names.ts';

export interface AccountInput {
	name: string;
	type: string;
	/** Optional, so either may be empty. */
	provider: string;
	ownerLabel: string;
}

export type AccountErrors = Partial<Record<keyof AccountInput, string>>;

export type SaveAccountResult =
	| { ok: true; id: number; name: string }
	| { ok: false; reason: 'invalid'; errors: AccountErrors }
	| { ok: false; reason: 'not_found' };

/** Every account, archived ones included, in display order. */
export function listAccounts(db: Db) {
	return db.select().from(accounts).orderBy(asc(accounts.sortOrder), asc(accounts.id)).all();
}

/** Each account in use with its money in and out for a month, without external ones. */
export function listAccountMonths(db: Db, period: YearMonth) {
	const { first, last } = monthBounds(period);
	const categories = listCategories(db);
	const inMonth = db
		.select()
		.from(transactions)
		.where(between(transactions.date, first, last))
		.all();
	return listAccounts(db)
		.filter((account) => account.active && account.type !== 'external')
		.map(({ id, name }) => ({ id, name, ...moneyInAndOut(id, categories, inMonth) }));
}

/** Every account with whether it is used, which decides how it can change. */
export function listAccountsForSettings(db: Db) {
	return listAccounts(db).map((account) => ({
		...account,
		isUsed: isAccountUsed(db, account.id)
	}));
}

export type AccountForSettings = ReturnType<typeof listAccountsForSettings>[number];

/**
 * Whether an account has transactions, real or expected, in either account column. Once this is true,
 * it can only be archived, not deleted, and its type is locked.
 */
export function isAccountUsed(db: Db, accountId: number): boolean {
	const used = db
		.select({ id: transactions.id })
		.from(transactions)
		.where(or(eq(transactions.accountId, accountId), eq(transactions.toAccountId, accountId)))
		.limit(1)
		.get();
	return used !== undefined || isExpectedToUse(db, { accountId });
}

function validate(db: Db, input: AccountInput, stored?: typeof accounts.$inferSelect) {
	const errors: AccountErrors = {};
	const name = cleanText(input.name);
	const provider = cleanText(input.provider);
	const ownerLabel = cleanText(input.ownerLabel);

	const problems = {
		name: nameProblem(name),
		provider: lengthProblem(provider, 'provider'),
		ownerLabel: lengthProblem(ownerLabel, 'owner')
	};
	if (problems.name) errors.name = problems.name;
	if (problems.provider) errors.provider = problems.provider;
	if (problems.ownerLabel) errors.ownerLabel = problems.ownerLabel;

	if (!Object.hasOwn(ACCOUNT_TYPES, input.type)) errors.type = 'Choose a type.';
	const type = input.type as AccountType;
	if (
		stored &&
		!errors.type &&
		!typeChoices(stored.type, isAccountUsed(db, stored.id)).includes(type)
	) {
		errors.type = `${stored.name} is in use, and this type would change its transactions.`;
	}
	return {
		errors,
		values: { name, type, provider: provider || null, ownerLabel: ownerLabel || null }
	};
}

/** Adds an account at the end of the list. */
export function createAccount(db: Db, input: AccountInput): SaveAccountResult {
	const { errors, values } = validate(db, input);
	if (Object.keys(errors).length > 0) return { ok: false, reason: 'invalid', errors };
	const last = db
		.select({ sortOrder: max(accounts.sortOrder) })
		.from(accounts)
		.get();
	const { id } = db
		.insert(accounts)
		.values({ ...values, sortOrder: (last?.sortOrder ?? 0) + 1 })
		.returning({ id: accounts.id })
		.get();
	return { ok: true, id, name: values.name };
}

export function updateAccount(db: Db, id: number, input: AccountInput): SaveAccountResult {
	return db.transaction(
		(tx) => {
			const stored = tx.select().from(accounts).where(eq(accounts.id, id)).get();
			if (!stored) return { ok: false, reason: 'not_found' };
			const { errors, values } = validate(db, input, stored);
			if (Object.keys(errors).length > 0) return { ok: false, reason: 'invalid', errors };
			tx.update(accounts).set(values).where(eq(accounts.id, id)).run();
			return { ok: true, id, name: values.name };
		},
		{ behavior: 'immediate' }
	);
}

/** Archives or restores an account. One that expected transactions use can't be archived. */
export function setAccountActive(db: Db, id: number, active: boolean): DeleteResult {
	return db.transaction(
		(tx) => {
			if (!active && isExpectedToUse(db, { accountId: id })) return { ok: false, reason: 'used' };
			const changed = tx
				.update(accounts)
				.set({ active })
				.where(eq(accounts.id, id))
				.returning({ name: accounts.name })
				.get();
			return changed ? { ok: true, name: changed.name } : { ok: false, reason: 'not_found' };
		},
		{ behavior: 'immediate' }
	);
}

export type DeleteResult =
	{ ok: true; name: string } | { ok: false; reason: 'not_found' } | { ok: false; reason: 'used' };

/** Deletes an account without transactions. */
export function deleteAccount(db: Db, id: number): DeleteResult {
	return db.transaction(
		(tx) => {
			if (isAccountUsed(db, id)) return { ok: false, reason: 'used' };
			const deleted = tx
				.delete(accounts)
				.where(eq(accounts.id, id))
				.returning({ name: accounts.name })
				.get();
			return deleted ? { ok: true, name: deleted.name } : { ok: false, reason: 'not_found' };
		},
		{ behavior: 'immediate' }
	);
}
