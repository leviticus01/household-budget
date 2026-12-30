import { effectOn } from './accounts.ts';
import { sum } from './money.ts';
import type { RunningTotalParts } from './running-total.ts';
import type { Account, Category, Transaction } from './types.ts';

// An audit compares the running total with what the real accounts hold.

/** One figure in an audit. `cents` is what it adds to the money available: card debt is negative. */
export type AuditEntry = { isCredit: boolean; cents: number };

/** A pending amount typed by hand, and what it does to the money available. */
export const MANUAL_TYPES = {
	checking_in: { label: 'Checking: money in', isCredit: false, sign: 1 },
	credit_charge: { label: 'Credit card: charge', isCredit: true, sign: -1 },
	checking_out: { label: 'Checking: money out', isCredit: false, sign: -1 },
	credit_back: { label: 'Credit card: refund or payment', isCredit: true, sign: 1 }
} as const;

export type ManualType = keyof typeof MANUAL_TYPES;

export function isManualType(type: string): type is ManualType {
	return Object.hasOwn(MANUAL_TYPES, type);
}

export function manualEntry(type: ManualType, sizeCents: number): AuditEntry {
	const { isCredit, sign } = MANUAL_TYPES[type];
	return { isCredit, cents: sign * sizeCents };
}

/**
 * A real balance as typed, without a sign. A card's is what is owed on it. `isReversed` means an
 * overdrawn account, or a card that has been overpaid.
 */
export function balanceEntry(
	isCredit: boolean,
	sizeCents: number,
	isReversed: boolean
): AuditEntry {
	// Subtracting from zero keeps 0 from turning into -0
	return { isCredit, cents: isCredit === isReversed ? sizeCents : 0 - sizeCents };
}

/**
 * What a transaction does to each of the accounts given that it touches. A card payment touches two,
 * and either one can be waiting for it.
 */
export function pendingSides<T extends Account>(
	transaction: Transaction,
	kind: Category['kind'],
	accounts: readonly T[]
): (AuditEntry & { account: T })[] {
	return accounts
		.filter(({ id }) => id === transaction.accountId || id === transaction.toAccountId)
		.map((account) => ({
			account,
			isCredit: account.type === 'credit',
			cents: effectOn(account.id, transaction, kind)
		}));
}

export type AuditFigures = {
	checkingCents: number;
	pendingCheckingCents: number;
	/** Negative while anything is owed. */
	creditCents: number;
	pendingCreditCents: number;
	/** Checking − credit, with what is pending: the money really available. */
	actualCents: number;
	/** Null while there is no starting balance. */
	runningTotalCents: number | null;
	/** Actual − running total, so positive means the accounts hold more. */
	differenceCents: number | null;
	/** The starting balance that makes the running total match the accounts. */
	suggestedStartCents: number;
};

export function auditFigures(
	balances: readonly AuditEntry[],
	pending: readonly AuditEntry[],
	{ startCents, addedCents }: RunningTotalParts
): AuditFigures {
	const total = (entries: readonly AuditEntry[], isCredit: boolean) =>
		sum(entries.filter((entry) => entry.isCredit === isCredit).map((entry) => entry.cents));
	const checkingCents = total(balances, false);
	const pendingCheckingCents = total(pending, false);
	const creditCents = total(balances, true);
	const pendingCreditCents = total(pending, true);
	const actualCents = checkingCents + pendingCheckingCents + creditCents + pendingCreditCents;
	const runningTotalCents = startCents === null ? null : startCents + addedCents;
	return {
		checkingCents,
		pendingCheckingCents,
		creditCents,
		pendingCreditCents,
		actualCents,
		runningTotalCents,
		differenceCents: runningTotalCents === null ? null : actualCents - runningTotalCents,
		suggestedStartCents: actualCents - addedCents
	};
}
