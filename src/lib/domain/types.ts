// The parts of each database row that calculations need. Rows from the schema fit these as they are.

/** `external` accounts are only the other end of a move. */
export type AccountType = 'checking' | 'savings' | 'credit' | 'external';

export type Account = { id: number; type: AccountType };

/**
 * How a category behaves. `transfer`, `card_payment` and `saving` move money between two accounts.
 * `saving` is money set aside in an external account, which counts as spending.
 */
export type CategoryKind = 'expense' | 'income' | 'transfer' | 'card_payment' | 'saving';

export type Category = {
	id: number;
	name: string;
	kind: CategoryKind;
	countsTowardTotals: boolean;
	sortOrder: number;
	active: boolean;
};

/** What a budget says for a month: a set amount or a percent of income. The other one is null. */
export type Plan = { amountCents: number | null; percentBp: number | null };

export type Budget = Plan & {
	year: number;
	categoryId: number;
	rule: 'fixed' | 'percent_of_income';
};

/** Replaces the year's budget in one month. */
export type BudgetOverride = Plan & {
	year: number;
	month: number;
	categoryId: number;
};

export type Transaction = {
	date: string;
	/** Positive in the category's normal direction; negative means money back. */
	amountCents: number;
	categoryId: number;
	accountId: number;
	toAccountId: number | null;
};
