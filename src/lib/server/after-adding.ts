import { formatDay } from '../domain/dates.ts';
import type { Db } from './db/connection.ts';
import { findExpectedFor } from './services/expected.ts';
import { findRepaidBy } from './services/transactions.ts';

/**
 * What to ask about a transaction just added: whether it is the expected one it looks like, or which
 * expense it paid back. Never both, because money back is never an expected transaction.
 */
export function askAbout(db: Db, transactionId: number, showExpected: boolean) {
	const match = showExpected ? findExpectedFor(db, transactionId) : null;
	return {
		match: match && { ...match, transactionId, day: formatDay(match.date) },
		repaid: findRepaidBy(db, transactionId).map(({ id, description, amountCents, date }) => ({
			id,
			description,
			amountCents,
			day: formatDay(date)
		}))
	};
}

export type AfterAdding = ReturnType<typeof askAbout>;
