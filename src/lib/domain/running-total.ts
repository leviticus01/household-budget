import { compareMonths, parseDate, type YearMonth } from './dates.ts';
import { sum } from './money.ts';
import { surplusFigures, surplusOf, type BudgetData, type SurplusFigures } from './month.ts';

/** An entered starting balance: the money available when that month opened. Can be negative. */
export type RunningTotalStart = YearMonth & {
	balanceCents: number;
	/** The day an audit set it, if one did. */
	auditDate?: string | null;
};

/** What a month's running total can start from. */
export type MonthStart = {
	/** The balance entered for this very month. */
	enteredCents: number | null;
	/** The day an audit set that balance, or null when it was entered by hand. */
	auditDate: string | null;
	/** The last balance entered before it, and what every month since added to it. */
	carried: ({ balanceCents: number; transferredCents: number } & SurplusFigures) | null;
	/** What transfers with external accounts add this month. See `externalTransfers`. */
	transferredCents: number;
};

type Entries = Pick<BudgetData, 'accounts' | 'categories' | 'transactions'>;

/**
 * Money transferred in from external accounts − money transferred out to them. It is no longer
 * available to spend, or newly is, but it isn't spending or income, so the surplus leaves it out.
 * Money set aside under a saving category is already in the surplus.
 */
export function externalTransfers(data: Entries): number {
	const kinds = new Map(data.categories.map((c) => [c.id, c.kind]));
	const external = new Set(data.accounts.filter((a) => a.type === 'external').map((a) => a.id));
	return sum(
		data.transactions.map(({ amountCents, accountId, toAccountId, categoryId }) => {
			if (kinds.get(categoryId) !== 'transfer' || toAccountId === null) return 0;
			return (
				(external.has(accountId) ? amountCents : 0) - (external.has(toAccountId) ? amountCents : 0)
			);
		})
	);
}

/** How much these transactions alone raise or lower the running total. */
export function runningTotalChange(data: Entries, countReimbursable: boolean): number {
	return externalTransfers(data) + surplusOf(surplusFigures(data), countReimbursable);
}

/** The last balance entered before a month, which is the one carried forward to it. */
export function lastStartBefore<T extends YearMonth>(
	starts: readonly T[],
	period: YearMonth
): T | null {
	return starts
		.filter((start) => compareMonths(start, period) < 0)
		.reduce<T | null>(
			(latest, start) => (latest === null || compareMonths(start, latest) > 0 ? start : latest),
			null
		);
}

export function monthStart(
	data: Entries & { starts: readonly RunningTotalStart[] },
	period: YearMonth
): MonthStart {
	const entered = data.starts.find((start) => compareMonths(start, period) === 0);
	const last = lastStartBefore(data.starts, period);
	const since = data.transactions.filter((t) => {
		const month = parseDate(t.date);
		return last && compareMonths(month, last) >= 0 && compareMonths(month, period) < 0;
	});
	const thisMonth = data.transactions.filter((t) => compareMonths(parseDate(t.date), period) === 0);
	return {
		enteredCents: entered?.balanceCents ?? null,
		auditDate: entered?.auditDate ?? null,
		carried: last && {
			balanceCents: last.balanceCents,
			transferredCents: externalTransfers({ ...data, transactions: since }),
			...surplusFigures({ ...data, transactions: since })
		},
		transferredCents: externalTransfers({ ...data, transactions: thisMonth })
	};
}

/**
 * The balance a month starts with, or null while nothing has been entered for it or any earlier
 * month. A carried balance is the previous month's running total, so it counts Reimbursable
 * whenever the surplus shown does.
 */
export function startingBalance(
	{ enteredCents, carried }: MonthStart,
	countReimbursable: boolean
): { cents: number; isEntered: boolean; carriedCents: number | null } | null {
	const carriedCents =
		carried &&
		carried.balanceCents + carried.transferredCents + surplusOf(carried, countReimbursable);
	const cents = enteredCents ?? carriedCents;
	return cents === null ? null : { cents, isEntered: enteredCents !== null, carriedCents };
}

/** What a month's running total is made of. Null while there is nothing to start from. */
export type RunningTotalParts = {
	startCents: number | null;
	/** The month's surplus and its transfers with external accounts. */
	addedCents: number;
};

/** A month's running total as real accounts would show it, so Reimbursable always counts. */
export function runningTotalParts(
	data: Entries & { starts: readonly RunningTotalStart[] },
	period: YearMonth
): RunningTotalParts {
	const start = monthStart(data, period);
	const thisMonth = data.transactions.filter((t) => compareMonths(parseDate(t.date), period) === 0);
	return {
		startCents: startingBalance(start, true)?.cents ?? null,
		addedCents: runningTotalChange({ ...data, transactions: thisMonth }, true)
	};
}
