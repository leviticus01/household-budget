import {
	auditFigures,
	balanceEntry,
	isManualType,
	manualEntry,
	type AuditEntry,
	type AuditFigures
} from './domain/audit.ts';
import { parseDollars } from './domain/money.ts';
import type { RunningTotalParts } from './domain/running-total.ts';

/** A new audit, as typed. */
export interface AuditFormValues {
	/** By account id. */
	balances: Record<string, { amount: string; isReversed: boolean }>;
	/** The `key` of each pending transaction added. */
	pending: string[];
	/** Pending amounts typed by hand. */
	manual: { amount: string; type: string }[];
	/** `accept`, `decline`, or empty before choosing. */
	decision: string;
}

export const EMPTY_AUDIT: AuditFormValues = {
	balances: {},
	pending: [],
	manual: [],
	decision: ''
};

/** What an audit is worked out from, besides what is typed. */
export interface AuditSources<Candidate = { key: string } & AuditEntry> {
	accounts: { id: number; isCredit: boolean }[];
	candidates: Candidate[];
	runningTotal: RunningTotalParts;
}

export interface AuditErrors {
	/** By account id. */
	balances?: Record<string, string>;
	/** By position in the list. */
	manual?: Record<string, string>;
	decision?: string;
}

export const MAX_AUDIT_CENTS = 10_000_000_00;

function amountProblem(cents: number | null): string | null {
	if (cents === null) return 'Enter an amount such as 1250.50, without a minus sign.';
	return cents > MAX_AUDIT_CENTS ? 'That amount is too large.' : null;
}

/**
 * Reads what was typed, the same way for the page as you type and for the service that saves it.
 * `figures` is null until every amount can be read.
 */
export function readAudit<Candidate extends { key: string } & AuditEntry>(
	values: AuditFormValues,
	sources: AuditSources<Candidate>
) {
	const errors: Required<Omit<AuditErrors, 'decision'>> = { balances: {}, manual: {} };

	const balances = sources.accounts.map(({ id, isCredit }) => {
		const typed = values.balances[id];
		const cents = parseDollars(typed?.amount ?? '');
		const problem = amountProblem(cents);
		if (problem) errors.balances[id] = problem;
		return { accountId: id, ...balanceEntry(isCredit, cents ?? 0, typed?.isReversed ?? false) };
	});
	const added = sources.candidates.filter(({ key }) => values.pending.includes(key));
	const manual = values.manual.flatMap(({ amount, type }, index) => {
		// An empty line is one that wasn't needed
		if (!amount.trim()) return [];
		const cents = parseDollars(amount);
		const problem = isManualType(type) ? amountProblem(cents) : 'Choose what it is.';
		if (problem) errors.manual[index] = problem;
		return isManualType(type) ? [{ type, ...manualEntry(type, cents ?? 0) }] : [];
	});

	const isValid = [errors.balances, errors.manual].every((found) => !Object.keys(found).length);
	const figures: AuditFigures | null = isValid
		? auditFigures(balances, [...added, ...manual], sources.runningTotal)
		: null;
	return { balances, added, manual, errors, figures };
}

/** Whether there is anything to accept or decline. */
export const needsDecision = (figures: AuditFigures) => figures.differenceCents !== 0;

/**
 * Stands for the comparison someone was looking at. It is sent with the form, so that nobody accepts
 * a starting balance worked out from figures that have changed since.
 */
export function comparisonSeen(
	month: string,
	{ startCents, addedCents }: RunningTotalParts,
	figures: AuditFigures | null
): string {
	return [month, startCents, addedCents, figures?.actualCents].map((x) => x ?? '').join(':');
}
