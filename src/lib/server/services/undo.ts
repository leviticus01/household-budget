import { and, eq } from 'drizzle-orm';
import { isDeepStrictEqual } from 'node:util';
import type { Db } from '../db/connection.ts';
import { categories, expectedOutcomes, expectedTransactions, transactions } from '../db/schema.ts';
import { restoreExpected } from './expected.ts';
import { validateTransaction } from './transactions.ts';

/** Everything about a transaction that undoing has to put back or check. */
export interface Snapshot {
	row: typeof transactions.$inferSelect;
	/** What its category was then, which decides what its amount means. */
	category: { kind: string; countsTowardTotals: boolean };
	/** The expected date it was entered as, if any. */
	outcome: typeof expectedOutcomes.$inferSelect | null;
}

/** What one action did, as much as is needed to undo it. */
export type Change =
	| { kind: 'transaction'; before: Snapshot | null; after: Snapshot | null }
	| { kind: 'discard'; expectedId: number; date: string; description: string };

/** A transaction as it is now, or null if there is none. */
export function snapshotOf(db: Db, id: number): Snapshot | null {
	const found = db
		.select({
			row: transactions,
			category: { kind: categories.kind, countsTowardTotals: categories.countsTowardTotals }
		})
		.from(transactions)
		.innerJoin(categories, eq(categories.id, transactions.categoryId))
		.where(eq(transactions.id, id))
		.get();
	if (!found) return null;
	const outcome = db
		.select()
		.from(expectedOutcomes)
		.where(eq(expectedOutcomes.transactionId, id))
		.get();
	return { ...found, outcome: outcome ?? null };
}

export type UndoResult =
	| { ok: true; message: string; transactionId: number | null }
	/**
	 * `changed`: someone has changed the same thing since. `unusable`: its category or an account has
	 * been deleted or changed, so it can't be as it was.
	 */
	| { ok: false; reason: 'changed' | 'unusable' };

const CHANGED: UndoResult = { ok: false, reason: 'changed' };
const UNUSABLE: UndoResult = { ok: false, reason: 'unusable' };

/** Puts back what one action changed, or changes nothing if that would undo something else too. */
export function undoChange(db: Db, change: Change): UndoResult {
	if (change.kind === 'discard') {
		const { expectedId, date, description } = change;
		return restoreExpected(db, expectedId, date)
			? { ok: true, message: `“${description}” put back.`, transactionId: null }
			: CHANGED;
	}
	const { before, after } = change;
	const id = (before ?? after)?.row.id;
	if (id === undefined) return CHANGED;
	return db.transaction(
		(): UndoResult => {
			const current = snapshotOf(db, id);
			// Includes when it was last saved, so any save since counts, whatever it changed
			if (!isDeepStrictEqual(current?.row, after?.row)) return CHANGED;
			if (!before) {
				// Opens its expected date again too
				db.delete(transactions).where(eq(transactions.id, id)).run();
				return {
					ok: true,
					message: `“${after!.row.description}” removed again.`,
					transactionId: id
				};
			}

			const { row, category, outcome } = before;
			const categoryNow = db
				.select({ kind: categories.kind, countsTowardTotals: categories.countsTowardTotals })
				.from(categories)
				.where(eq(categories.id, row.categoryId))
				.get();
			if (!isDeepStrictEqual(categoryNow, category)) return UNUSABLE;
			if (!validateTransaction(db, row, row).ok) return UNUSABLE;

			const movesOutcome = !isDeepStrictEqual(outcome, after?.outcome ?? null);
			if (movesOutcome && after && !isDeepStrictEqual(current?.outcome, after.outcome)) {
				return CHANGED;
			}
			// An expected transaction deleted since has no dates to mark
			const marked =
				movesOutcome && outcome && hasExpected(db, outcome.expectedId) ? outcome : null;
			if (marked && isDealtWith(db, marked)) return CHANGED;

			if (current) db.update(transactions).set(row).where(eq(transactions.id, id)).run();
			// Under its own id, which nothing else has had since
			else db.insert(transactions).values(row).run();
			if (movesOutcome) {
				db.delete(expectedOutcomes).where(eq(expectedOutcomes.transactionId, id)).run();
			}
			if (marked) db.insert(expectedOutcomes).values(marked).run();
			return {
				ok: true,
				message: `“${row.description}” ${current ? 'is as it was before' : 'put back'}.`,
				transactionId: id
			};
		},
		{ behavior: 'immediate' }
	);
}

const hasExpected = (db: Db, id: number) =>
	db.select().from(expectedTransactions).where(eq(expectedTransactions.id, id)).get() !== undefined;

const isDealtWith = (db: Db, { expectedId, date }: { expectedId: number; date: string }) =>
	db
		.select()
		.from(expectedOutcomes)
		.where(and(eq(expectedOutcomes.expectedId, expectedId), eq(expectedOutcomes.date, date)))
		.get() !== undefined;
