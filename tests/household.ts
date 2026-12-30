import type { StarterSet } from '../src/lib/server/db/seed.ts';

/** An invented household that the tests start from. It has more in it than a real new database. */
export const TEST_HOUSEHOLD: StarterSet = {
	budgetYear: 2027,
	accounts: [
		{ name: 'Northbank', provider: 'Northbank', type: 'checking', ownerLabel: 'Joint' },
		{ name: 'Bluebird', provider: 'Union', type: 'credit' },
		{ name: 'Maple', provider: 'Union', type: 'credit' },
		{ name: 'Skyline', provider: 'Beacon', type: 'credit' },
		{ name: 'Cashback', provider: 'Beacon', type: 'credit' },
		{ name: 'Voyager', provider: 'Union', type: 'credit' },
		{ name: 'Northbank Investing: Investments', provider: 'Northbank', type: 'external' },
		{ name: 'Northbank Investing: Savings', provider: 'Northbank', type: 'external' },
		{ name: 'Harbor HSA', provider: 'Harbor', type: 'external' },
		{ name: 'Northbank IRA: Alex', provider: 'Northbank', type: 'external', ownerLabel: 'Alex' }
	],
	categories: [
		{ name: 'Rent & Utilities', kind: 'expense', budget: { amountCents: 1_500_00 } },
		{ name: 'Charity', kind: 'expense', budget: { percentBp: 1000 } },
		{ name: 'Loans', kind: 'expense', budget: { amountCents: 300_00 } },
		{ name: 'Health', kind: 'expense', budget: { amountCents: 100_00 } },
		{ name: 'Grocery', kind: 'expense', budget: { amountCents: 400_00 } },
		{ name: 'Car', kind: 'expense', budget: { amountCents: 350_00 } },
		{ name: 'Necessities', kind: 'expense', budget: { amountCents: 150_00 } },
		{ name: 'Travel', kind: 'expense', budget: { amountCents: 250_00 } },
		{ name: 'Food/Drink', kind: 'expense', budget: { amountCents: 250_00 } },
		{ name: 'Giving', kind: 'expense', budget: { amountCents: 100_00 } },
		{ name: 'Spending', kind: 'expense', budget: { amountCents: 300_00 } },
		{ name: 'Salary', kind: 'income', budget: { amountCents: 4_000_00 } },
		{ name: 'Freelance', kind: 'income', budget: { amountCents: 1_000_00 } },
		{ name: 'Misc', kind: 'income', budget: { amountCents: 0 } },
		{ name: 'Transfers', kind: 'transfer' },
		{ name: 'Savings', kind: 'saving', budget: { amountCents: 400_00 } },
		{ name: 'Investments', kind: 'saving', budget: { amountCents: 400_00 } },
		{ name: 'CC payments', kind: 'card_payment' },
		{ name: 'Reimbursable', kind: 'expense', countsTowardTotals: false }
	]
};
