import { and, between, eq } from 'drizzle-orm';
import { monthBounds, monthText, parseMonth, type YearMonth } from '../../domain/dates.ts';
import {
	lastStartBefore,
	monthStart,
	runningTotalParts,
	type MonthStart,
	type RunningTotalParts
} from '../../domain/running-total.ts';
import type { Transaction } from '../../domain/types.ts';
import type { Db } from '../db/connection.ts';
import { runningTotalStarts, transactions } from '../db/schema.ts';
import { listAccounts } from './accounts.ts';
import { listCategories } from './categories.ts';

const MAX_BALANCE_CENTS = 10_000_000_00;

/** What the form has to supply. Null means missing, or not readable as that type. */
export interface StartInput {
	month: YearMonth | null;
	/** Without a sign. */
	sizeCents: number | null;
	isBelowZero: boolean;
}

export type StartErrors = Partial<Record<'month' | 'sizeCents', string>>;

export type SaveStartResult =
	{ ok: true; month: YearMonth; balanceCents: number } | { ok: false; errors: StartErrors };

function readEntries(db: Db, period: YearMonth) {
	const starts = db.select().from(runningTotalStarts).all();
	const last = lastStartBefore(starts, period);
	return {
		accounts: listAccounts(db),
		categories: listCategories(db),
		// This month's, and everything since the balance being carried forward, however long ago
		transactions: db
			.select()
			.from(transactions)
			.where(
				between(transactions.date, monthBounds(last ?? period).first, monthBounds(period).last)
			)
			.all(),
		starts
	};
}

/** What a month's running total can start from. `extra` is open expected dates to count as real. */
export function getMonthStart(
	db: Db,
	period: YearMonth,
	extra: readonly Transaction[] = []
): MonthStart {
	const entries = readEntries(db, period);
	return monthStart({ ...entries, transactions: [...entries.transactions, ...extra] }, period);
}

/** What a month's running total is made of, always counting Reimbursable. */
export function getRunningTotalParts(db: Db, period: YearMonth): RunningTotalParts {
	return runningTotalParts(readEntries(db, period), period);
}

/**
 * Enters what a month starts with, replacing what was entered before. `auditDate` is the day of the
 * audit that set it, and is left out when it was entered by hand.
 */
export function saveMonthStart(
	db: Db,
	input: StartInput,
	updatedBy: number,
	auditDate: string | null = null
): SaveStartResult {
	const errors: StartErrors = {};
	const { sizeCents, isBelowZero } = input;

	// Reading it back also refuses months that aren't real
	const month = input.month && parseMonth(monthText(input.month));
	if (!month) errors.month = 'Choose a month.';
	if (sizeCents === null || !Number.isSafeInteger(sizeCents) || sizeCents < 0) {
		errors.sizeCents = 'Enter an amount such as 1250.50, without a minus sign.';
	} else if (sizeCents > MAX_BALANCE_CENTS) {
		errors.sizeCents = 'That amount is too large.';
	}
	if (!month || sizeCents === null || Object.keys(errors).length > 0) return { ok: false, errors };

	const balanceCents = isBelowZero ? 0 - sizeCents : sizeCents;
	db.insert(runningTotalStarts)
		.values({ ...month, balanceCents, auditDate, updatedBy })
		.onConflictDoUpdate({
			target: [runningTotalStarts.year, runningTotalStarts.month],
			set: { balanceCents, auditDate, updatedBy, updatedAt: new Date() }
		})
		.run();
	return { ok: true, month, balanceCents };
}

/**
 * Takes back an entered balance, so the month starts from the one carried forward again. Returns
 * the balance it had, or null if there was none.
 */
export function removeMonthStart(db: Db, { year, month }: YearMonth): number | null {
	const removed = db
		.delete(runningTotalStarts)
		.where(and(eq(runningTotalStarts.year, year), eq(runningTotalStarts.month, month)))
		.returning({ balanceCents: runningTotalStarts.balanceCents })
		.get();
	return removed?.balanceCents ?? null;
}
