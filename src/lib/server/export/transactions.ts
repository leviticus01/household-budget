import { CATEGORY_KINDS } from '../../domain/categories.ts';
import { runningTotalChange } from '../../domain/running-total.ts';
import { moneyDirection } from '../../domain/transactions.ts';
import type { Db } from '../db/connection.ts';
import { listAccounts } from '../services/accounts.ts';
import { listCategories } from '../services/categories.ts';
import { listTransactions, type TransactionFilters } from '../services/transactions.ts';
import { toCsv, type CsvCell } from './csv.ts';

const HEADINGS = [
	'Date',
	'Description',
	'Category',
	'Type',
	'Account',
	'To account',
	'Amount',
	'Running total change',
	'Pending',
	'Reimbursed',
	'Notes'
];

const yesOrNo = (value: boolean) => (value ? 'Yes' : 'No');

/** Every transaction that matches, however many the page shows, in the same order. */
export function transactionsCsv(
	db: Db,
	filters: TransactionFilters,
	countReimbursable: boolean
): string {
	const accounts = listAccounts(db);
	const categories = listCategories(db);
	const rows = listTransactions(db, filters).rows.map((row): CsvCell[] => {
		const change = runningTotalChange(
			{ accounts, categories, transactions: [row] },
			countReimbursable
		);
		return [
			row.date,
			row.description,
			row.categoryName,
			CATEGORY_KINDS[row.kind],
			row.accountName,
			row.toAccountName ?? '',
			// Signed as in the list: a move between accounts has no sign
			{ cents: Math.abs(row.amountCents) * (moneyDirection(row) < 0 ? -1 : 1) },
			{ cents: change },
			yesOrNo(row.pending),
			yesOrNo(row.reimbursed),
			row.notes ?? ''
		];
	});
	return toCsv([HEADINGS, ...rows]);
}
