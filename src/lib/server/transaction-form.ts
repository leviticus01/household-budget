import { parseDollars } from '../domain/money.ts';
import type { TransactionFormValues } from '../transaction-form.ts';
import { readId, textField } from './form-data.ts';
import type { TransactionInput } from './services/transactions.ts';

/** Reads the submitted form both as typed, to show it again, and as input for the service. */
export function readTransactionForm(form: FormData): {
	values: TransactionFormValues;
	input: TransactionInput;
} {
	const values: TransactionFormValues = {
		amount: textField(form, 'amount'),
		date: textField(form, 'date'),
		description: textField(form, 'description'),
		categoryId: textField(form, 'categoryId'),
		accountId: textField(form, 'accountId'),
		toAccountId: textField(form, 'toAccountId'),
		notes: textField(form, 'notes'),
		moneyBack: form.has('moneyBack'),
		reimbursed: form.has('reimbursed'),
		pending: form.has('pending')
	};
	const size = parseDollars(values.amount);
	return {
		values,
		input: {
			date: values.date,
			amountCents: size && values.moneyBack ? -size : size,
			description: values.description,
			categoryId: readId(values.categoryId),
			accountId: readId(values.accountId),
			toAccountId: readId(values.toAccountId),
			notes: values.notes,
			reimbursed: values.reimbursed,
			pending: values.pending
		}
	};
}
