import { and, asc, count, eq, isNotNull, isNull } from 'drizzle-orm';
import { randomBytes } from 'node:crypto';
import type { Db } from '../db/connection.ts';
import {
	audits,
	categoryPositions,
	pageSections,
	runningTotalStarts,
	sessions,
	startingBalances,
	transactions,
	userPreferences,
	users,
	yearSections
} from '../db/schema.ts';
import { hashPassword, passwordProblem } from './passwords.ts';

const MAX_USERNAME_LENGTH = 50;

/** Usernames ignore case, because phones like to capitalize the first letter. */
export function normalizeUsername(username: string): string {
	return username.trim().toLowerCase();
}

/** Returns what is wrong with a normalized username, or null if it is acceptable. */
export function usernameProblem(username: string): string | null {
	if (!username) return 'The username is required.';
	if (/\s/.test(username)) return "The username can't contain spaces.";
	if (username.length > MAX_USERNAME_LENGTH) {
		return `The username can't be longer than ${MAX_USERNAME_LENGTH} characters.`;
	}
	return null;
}

/** Someone who can sign in. People who were deleted are never found. */
export function findUser(db: Db, username: string) {
	return db
		.select()
		.from(users)
		.where(and(eq(users.username, normalizeUsername(username)), isNull(users.deletedAt)))
		.get();
}

export interface NewUser {
	username: string;
	displayName: string;
	password: string;
}

/** Adds a user and returns their id. Throws an Error with a readable message if a value is invalid. */
export async function createUser(db: Db, input: NewUser): Promise<number> {
	const username = normalizeUsername(input.username);
	const displayName = input.displayName.trim();
	const problem =
		usernameProblem(username) ??
		(displayName ? null : 'The display name is required.') ??
		passwordProblem(input.password);
	if (problem) throw new Error(problem);
	if (findUser(db, username)) throw new Error(`The username "${username}" is already taken.`);

	const passwordHash = await hashPassword(input.password);
	return db
		.insert(users)
		.values({ username, displayName, passwordHash })
		.returning({ id: users.id })
		.get().id;
}

/** How many shared records name this user. Their row is kept while there are any. */
function countRecords(db: Db, userId: number) {
	const entered = db
		.select({ total: count() })
		.from(transactions)
		.where(eq(transactions.createdBy, userId))
		.get();
	// Balances entered for accounts in the past still name whoever entered them
	const balances = [runningTotalStarts, startingBalances].map(
		(table) =>
			db.select({ total: count() }).from(table).where(eq(table.updatedBy, userId)).get()?.total ?? 0
	);
	const audited = db
		.select({ total: count() })
		.from(audits)
		.where(eq(audits.createdBy, userId))
		.get();
	return {
		transactions: entered?.total ?? 0,
		startingBalances: balances[0] + balances[1],
		audits: audited?.total ?? 0
	};
}

/** Whether any shared record names a user, given how many there are of each. */
export function hasRecords(records: ReturnType<typeof countRecords>): boolean {
	return records.transactions + records.startingBalances + records.audits > 0;
}

/** Everyone who can sign in, oldest first, without their password hashes. */
export function listUsers(db: Db) {
	return db
		.select({
			id: users.id,
			username: users.username,
			displayName: users.displayName,
			createdAt: users.createdAt
		})
		.from(users)
		.where(isNull(users.deletedAt))
		.orderBy(asc(users.id))
		.all()
		.map((user) => ({ ...user, ...countRecords(db, user.id) }));
}

/** People who were deleted, and whose row is kept because shared records name them. */
export function listDeletedUsers(db: Db): { displayName: string; deletedAt: Date }[] {
	return db
		.select({ displayName: users.displayName, deletedAt: users.deletedAt })
		.from(users)
		.where(isNotNull(users.deletedAt))
		.orderBy(asc(users.deletedAt), asc(users.id))
		.all()
		.map(({ displayName, deletedAt }) => ({ displayName, deletedAt: deletedAt! }));
}

/** Tables that hold only one person's own rows, which go when that person is deleted. */
export const PERSONAL_TABLES = [
	sessions,
	userPreferences,
	categoryPositions,
	pageSections,
	yearSections
];

export type DeleteUserResult =
	| ({ ok: true; displayName: string } & ReturnType<typeof countRecords>)
	| { ok: false; reason: 'not_found' | 'last_user' };

/**
 * Deletes a user for good, along with their sessions, preferences and own ordering, and frees their
 * username. Shared records keep naming whoever entered them, so if any do, the row stays without a
 * way to sign in. Refuses to delete the last person who can.
 */
export async function deleteUser(
	db: Db,
	username: string,
	now = new Date()
): Promise<DeleteUserResult> {
	const unknownPassword = await hashPassword(randomBytes(32).toString('base64url'));
	return db.transaction(
		(tx) => {
			const user = findUser(db, username);
			if (!user) return { ok: false, reason: 'not_found' };
			if (listUsers(db).length === 1) return { ok: false, reason: 'last_user' };

			const records = countRecords(db, user.id);
			if (hasRecords(records)) {
				for (const table of PERSONAL_TABLES) {
					tx.delete(table).where(eq(table.userId, user.id)).run();
				}
				tx.update(users)
					.set({
						// No one can choose a username with spaces, or sign in with one
						username: `deleted user ${user.id}`,
						passwordHash: unknownPassword,
						deletedAt: now
					})
					.where(eq(users.id, user.id))
					.run();
			} else {
				tx.delete(users).where(eq(users.id, user.id)).run();
			}
			return { ok: true, displayName: user.displayName, ...records };
		},
		{ behavior: 'immediate' }
	);
}
