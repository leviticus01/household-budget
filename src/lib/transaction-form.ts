import { toDollarsInput } from './domain/money.ts';

/** The transaction form's fields as typed. Ids are strings, and empty when nothing is chosen. */
export interface TransactionFormValues {
	amount: string;
	date: string;
	description: string;
	categoryId: string;
	accountId: string;
	toAccountId: string;
	notes: string;
	moneyBack: boolean;
	reimbursed: boolean;
	pending: boolean;
}

export function newTransactionValues(date: string, accountId: string): TransactionFormValues {
	return {
		amount: '',
		date,
		description: '',
		categoryId: '',
		accountId,
		toAccountId: '',
		notes: '',
		moneyBack: false,
		reimbursed: false,
		pending: false
	};
}

/** A saved transaction as it should appear in the form for editing. */
export function savedTransactionValues(transaction: {
	amountCents: number;
	date: string;
	description: string;
	categoryId: number;
	accountId: number;
	toAccountId: number | null;
	notes: string | null;
	reimbursed: boolean;
	pending: boolean;
}): TransactionFormValues {
	return {
		amount: toDollarsInput(transaction.amountCents),
		date: transaction.date,
		description: transaction.description,
		categoryId: String(transaction.categoryId),
		accountId: String(transaction.accountId),
		toAccountId: transaction.toAccountId === null ? '' : String(transaction.toAccountId),
		notes: transaction.notes ?? '',
		moneyBack: transaction.amountCents < 0,
		reimbursed: transaction.reimbursed,
		pending: transaction.pending
	};
}
