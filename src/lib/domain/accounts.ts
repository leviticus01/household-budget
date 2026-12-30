import { sum } from './money.ts';
import { movesMoney } from './transactions.ts';
import type { AccountType, Category, Transaction } from './types.ts';

export const ACCOUNT_TYPES: Record<AccountType, string> = {
	checking: 'Checking',
	savings: 'Savings',
	credit: 'Credit card',
	external: 'External'
};

/**
 * The types an account can change to, its own included. Once an account has transactions, only
 * checking and savings can be swapped: they behave the same.
 */
export function typeChoices(current: AccountType, isLocked: boolean): AccountType[] {
	if (!isLocked) return Object.keys(ACCOUNT_TYPES) as AccountType[];
	return current === 'checking' || current === 'savings' ? ['checking', 'savings'] : [current];
}

/** How much one transaction adds to (or, when negative, takes from) an account. */
export function effectOn(
	accountId: number,
	transaction: Transaction,
	kind: Category['kind']
): number {
	const { amountCents, accountId: from, toAccountId: to } = transaction;
	if (movesMoney(kind)) {
		if (to === null || to === from) throw new Error('A transfer needs two different accounts');
		return (to === accountId ? amountCents : 0) - (from === accountId ? amountCents : 0);
	}
	if (from !== accountId) return 0;
	return kind === 'income' ? amountCents : 0 - amountCents;
}

/** What went into and out of an account in the transactions given. */
export function moneyInAndOut(
	accountId: number,
	categories: readonly Pick<Category, 'id' | 'kind'>[],
	transactions: readonly Transaction[]
): { moneyInCents: number; moneyOutCents: number } {
	const kinds = new Map(categories.map((c) => [c.id, c.kind]));
	const effects = transactions
		.filter((t) => t.accountId === accountId || t.toAccountId === accountId)
		.map((t) => {
			const kind = kinds.get(t.categoryId);
			if (!kind) throw new Error(`Unknown category ${t.categoryId}`);
			return effectOn(accountId, t, kind);
		});
	return {
		moneyInCents: sum(effects.filter((cents) => cents > 0)),
		moneyOutCents: 0 - sum(effects.filter((cents) => cents < 0))
	};
}
