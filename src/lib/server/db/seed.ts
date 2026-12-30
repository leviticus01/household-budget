import type { Db } from './connection.ts';
import { accounts, budgets, categories } from './schema.ts';

type StarterCategory = {
	name: string;
	kind: typeof categories.$inferInsert.kind;
	/** Only for categories that have a choice: transfers and card payments never count. */
	countsTowardTotals?: boolean;
	budget?: { amountCents: number } | { percentBp: number };
};

/** What a new database starts with. */
export type StarterSet = {
	accounts: Omit<typeof accounts.$inferInsert, 'sortOrder'>[];
	categories: StarterCategory[];
	/** The year of the categories' budgets. Needed only if any has one. */
	budgetYear?: number;
};

/** Common accounts and categories, to rename, add to or delete in Settings. It has no budgets. */
export const STARTER_SET: StarterSet = {
	accounts: [
		{ name: 'Checking', type: 'checking' },
		{ name: 'Credit card', type: 'credit' },
		{ name: 'Savings account', type: 'external' },
		{ name: 'Investment account', type: 'external' }
	],
	categories: [
		{ name: 'Housing & Utilities', kind: 'expense' },
		{ name: 'Groceries', kind: 'expense' },
		{ name: 'Transportation', kind: 'expense' },
		{ name: 'Health', kind: 'expense' },
		{ name: 'Insurance', kind: 'expense' },
		{ name: 'Household', kind: 'expense' },
		{ name: 'Eating out', kind: 'expense' },
		{ name: 'Entertainment', kind: 'expense' },
		{ name: 'Travel', kind: 'expense' },
		{ name: 'Gifts & Donations', kind: 'expense' },
		{ name: 'Other expenses', kind: 'expense' },
		{ name: 'Paycheck', kind: 'income' },
		{ name: 'Other income', kind: 'income' },
		{ name: 'Transfers', kind: 'transfer' },
		{ name: 'Savings', kind: 'saving' },
		{ name: 'Investments', kind: 'saving' },
		{ name: 'Card payments', kind: 'card_payment' },
		{ name: 'Reimbursable', kind: 'expense', countsTowardTotals: false }
	]
};

const neverCounts = (kind: StarterCategory['kind']) =>
	kind === 'transfer' || kind === 'card_payment';

/**
 * Adds the starting accounts and categories, once per database. Returns whether it did.
 *
 * SQLite's `user_version` records that seeding is finished. It is set in the same transaction as
 * the rows, so an interrupted first start is retried, and anything the owners later delete stays deleted.
 */
export function seedIfNew(db: Db, starter: StarterSet = STARTER_SET): boolean {
	return db.transaction(
		(tx) => {
			if (db.$client.pragma('user_version', { simple: true }) !== 0) return false;

			tx.insert(accounts)
				.values(starter.accounts.map((account, i) => ({ ...account, sortOrder: i + 1 })))
				.run();

			for (const [i, category] of starter.categories.entries()) {
				const { name, kind, budget } = category;
				const countsTowardTotals = category.countsTowardTotals ?? !neverCounts(kind);
				const { id } = tx
					.insert(categories)
					.values({ name, kind, countsTowardTotals, sortOrder: i + 1 })
					.returning({ id: categories.id })
					.get();
				if (!budget) continue;
				if (!starter.budgetYear) throw new Error(`The budget for ${name} needs a year`);
				tx.insert(budgets)
					.values({
						year: starter.budgetYear,
						categoryId: id,
						rule: 'percentBp' in budget ? 'percent_of_income' : 'fixed',
						...budget
					})
					.run();
			}

			db.$client.pragma('user_version = 1');
			return true;
		},
		{ behavior: 'immediate' }
	);
}
