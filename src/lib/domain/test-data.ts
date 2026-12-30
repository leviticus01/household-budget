import type { BudgetData } from './month.ts';
import type { Account, Budget, Category, Transaction } from './types.ts';

// A small household used by the calculation tests: $1,000 rent, a 10% charity, $310 of food and
// $5,000 of pay, plus money set aside and the categories that never count.

export const CHECKING = 1;
export const CARD = 2;
export const IRA = 3;

export const ACCOUNTS: Account[] = [
	{ id: CHECKING, type: 'checking' },
	{ id: CARD, type: 'credit' },
	{ id: IRA, type: 'external' }
];

function category(id: number, name: string, kind: Category['kind'], counts = true): Category {
	return { id, name, kind, countsTowardTotals: counts, sortOrder: id, active: true };
}

export const RENT = category(1, 'RENT', 'expense');
export const CHARITY = category(2, 'CHARITY', 'expense');
export const FOOD = category(3, 'FOOD', 'expense');
export const INVESTMENTS_OUT = category(4, 'INVESTMENTS', 'expense');
export const REIMBURSABLE = category(5, 'REIMBURSABLE', 'expense', false);
export const PAY = category(6, 'PAY', 'income');
export const INVESTMENTS_IN = category(7, 'INVESTMENTS', 'income');
export const CARD_PAYMENTS = category(8, 'CC PAYMENTS', 'card_payment', false);
export const RETIREMENT = category(9, 'RETIREMENT', 'saving');
export const TRANSFERS = category(10, 'TRANSFERS', 'transfer', false);

export const CATEGORIES = [
	RENT,
	CHARITY,
	FOOD,
	INVESTMENTS_OUT,
	REIMBURSABLE,
	PAY,
	INVESTMENTS_IN,
	CARD_PAYMENTS,
	RETIREMENT
];

export function fixed(category: Category, amountCents: number, year = 2027): Budget {
	return { year, categoryId: category.id, rule: 'fixed', amountCents, percentBp: null };
}

export function percent(category: Category, percentBp: number, year = 2027): Budget {
	return {
		year,
		categoryId: category.id,
		rule: 'percent_of_income',
		amountCents: null,
		percentBp
	};
}

export function entry(
	date: string,
	category: Category,
	amountCents: number,
	accountId = CHECKING,
	toAccountId: number | null = null
): Transaction {
	return { date, categoryId: category.id, amountCents, accountId, toAccountId };
}

export function household(changes: Partial<BudgetData> = {}): BudgetData {
	return {
		accounts: ACCOUNTS,
		categories: CATEGORIES,
		budgets: [
			fixed(RENT, 1_000_00),
			percent(CHARITY, 1000),
			fixed(FOOD, 310_00),
			fixed(PAY, 5_000_00)
		],
		overrides: [],
		transactions: [],
		...changes
	};
}

/** The same categories with one of them archived. */
export function archive(category: Category): Category[] {
	return CATEGORIES.map((c) => (c.id === category.id ? { ...c, active: false } : c));
}
