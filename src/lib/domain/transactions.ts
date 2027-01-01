import type { Account, AccountType, Category, CategoryKind, Transaction } from './types.ts';

// What each kind of category allows. The form uses these to offer choices, and the transaction
// service to refuse anything else.

/** Whether a category's spending gets paid back, as in Reimbursable: an expense that never counts. */
export function isReimbursable(category: Pick<Category, 'kind' | 'countsTowardTotals'>): boolean {
	return category.kind === 'expense' && !category.countsTowardTotals;
}

/** Whether a transaction is a cost to be paid back. The repayment, which is money back, isn't. */
export function canBeReimbursed(
	category: Pick<Category, 'kind' | 'countsTowardTotals'>,
	amountCents: number
): boolean {
	return isReimbursable(category) && amountCents > 0;
}

/**
 * The expenses that a repayment may have paid back: the same amount exactly, in the same category,
 * and not ticked as reimbursed yet. Oldest first. Empty if it isn't a repayment.
 */
export function findRepaid<
	T extends Pick<Transaction, 'date' | 'amountCents' | 'categoryId'> & {
		id: number;
		reimbursed: boolean;
	}
>(
	repayment: Pick<Transaction, 'amountCents' | 'categoryId'> &
		Pick<Category, 'kind' | 'countsTowardTotals'>,
	transactions: readonly T[]
): T[] {
	if (!isReimbursable(repayment) || repayment.amountCents >= 0) return [];
	return transactions
		.filter(
			({ amountCents, categoryId, reimbursed }) =>
				!reimbursed && categoryId === repayment.categoryId && amountCents === -repayment.amountCents
		)
		.sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
}

/** Whether the money moves from one account to another, rather than being spent or earned. */
export function movesMoney(kind: CategoryKind): boolean {
	return kind === 'transfer' || kind === 'card_payment' || kind === 'saving';
}

/** External accounts are only ever the other end of a move. */
export function canUseAccount(kind: CategoryKind, type: AccountType): boolean {
	return type !== 'external' || kind === 'transfer' || kind === 'saving';
}

/** Whether a move of this kind can go from one account to the other. */
export function canMoveBetween(kind: CategoryKind, from: Account, to: Account): boolean {
	if (!movesMoney(kind) || from.id === to.id) return false;
	const externalEnds = [from, to].filter((account) => account.type === 'external').length;
	if (kind === 'card_payment') return externalEnds === 0;
	// Which end is external is what tells money set aside from money taken back
	if (kind === 'saving') return externalEnds === 1;
	return externalEnds < 2;
}

/**
 * What a transaction adds to its category's total. Money set aside in an external account adds to
 * a saving category, and money coming back from one is subtracted.
 */
export function categoryAmount(
	transaction: Pick<Transaction, 'amountCents' | 'accountId' | 'toAccountId'>,
	kind: CategoryKind,
	accounts: ReadonlyMap<number, AccountType>
): number {
	const { amountCents, accountId, toAccountId } = transaction;
	if (kind !== 'saving') return amountCents;
	const isFromExternal = accounts.get(accountId) === 'external';
	const isToExternal = toAccountId !== null && accounts.get(toAccountId) === 'external';
	// Guessing a direction would make the totals quietly wrong
	if (isFromExternal === isToExternal) {
		throw new Error('Money set aside needs an external account at exactly one end');
	}
	return isToExternal ? amountCents : 0 - amountCents;
}

/** Whether money came in (1), was spent or set aside (-1), or only moved (0). */
export function moneyDirection(transaction: {
	kind: CategoryKind;
	amountCents: number;
	accountType: AccountType;
}): number {
	const { kind, amountCents, accountType } = transaction;
	if (kind === 'saving') return accountType === 'external' ? 1 : -1;
	if (movesMoney(kind)) return 0;
	return Math.sign(amountCents) * (kind === 'income' ? 1 : -1);
}

/** What came in, and what was spent or set aside. Money that only moved is in neither. */
export function inAndOut(transactions: readonly Parameters<typeof moneyDirection>[0][]): {
	inCents: number;
	outCents: number;
} {
	const size = (direction: number) =>
		transactions
			.filter((transaction) => moneyDirection(transaction) === direction)
			.reduce((total, { amountCents }) => total + Math.abs(amountCents), 0);
	return { inCents: size(1), outCents: size(-1) };
}
