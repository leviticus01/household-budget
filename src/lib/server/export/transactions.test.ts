import { beforeEach, expect, it } from 'vitest';
import { users } from '../db/schema.ts';
import { listAccounts } from '../services/accounts.ts';
import { listCategories } from '../services/categories.ts';
import { createTransaction, type TransactionFilters } from '../services/transactions.ts';
import { useTestDatabase } from '../test-db.ts';
import { transactionsCsv } from './transactions.ts';

const context = useTestDatabase();
let userId: number;

beforeEach(() => {
	userId = context.db
		.insert(users)
		.values({ username: 'alex', displayName: 'Alex', passwordHash: 'unused' })
		.returning({ id: users.id })
		.get().id;
});

interface Entry {
	category: string;
	account?: string;
	to?: string;
	cents?: number;
	date?: string;
	notes?: string;
	pending?: boolean;
	reimbursed?: boolean;
}

function add(description: string, entry: Entry) {
	const { category, account = 'Northbank', to, cents = 50_00, date = '2027-01-05' } = entry;
	const accountId = (name?: string) =>
		listAccounts(context.db).find((a) => a.name === name)?.id ?? null;
	const result = createTransaction(
		context.db,
		{
			date,
			amountCents: cents,
			description,
			categoryId: listCategories(context.db).find((c) => c.name === category)!.id,
			accountId: accountId(account),
			toAccountId: accountId(to),
			notes: entry.notes ?? null,
			pending: entry.pending ?? false,
			reimbursed: entry.reimbursed ?? false
		},
		userId
	);
	if (!result.ok) throw new Error(JSON.stringify(result));
}

const lines = (filters: TransactionFilters = {}, countReimbursable = true) =>
	transactionsCsv(context.db, { oldestFirst: true, ...filters }, countReimbursable)
		.replace('\uFEFF', '')
		.trimEnd()
		.split('\r\n');

it('gives every detail of each transaction', () => {
	add('Corner shop', { category: 'Grocery', notes: 'Milk, eggs', pending: true });
	expect(lines()).toEqual([
		'Date,Description,Category,Type,Account,To account,Amount,Running total change,Pending,Reimbursed,Notes',
		'2027-01-05,Corner shop,Grocery,Expense,Northbank,,-50.00,-50.00,Yes,No,"Milk, eggs"'
	]);
});

it('signs amounts as the list does, and says what each did to the running total', () => {
	const external = 'Northbank Investing: Savings';
	add('Pay', { category: 'Salary' });
	add('Refund', { category: 'Grocery', cents: -50_00 });
	add('Card', { category: 'CC payments', to: 'Maple' });
	add('Out', { category: 'Transfers', to: external });
	add('In', { category: 'Transfers', account: external, to: 'Northbank' });
	add('Set aside', { category: 'Savings', to: external });
	add('Taken back', { category: 'Savings', account: external, to: 'Northbank' });
	add('Work trip', { category: 'Reimbursable' });
	const figures = (countReimbursable: boolean) =>
		lines({}, countReimbursable)
			.slice(1)
			.map((line) => {
				const cells = line.split(',');
				return [cells[1], cells[6], cells[7]];
			});
	expect(figures(true)).toEqual([
		['Pay', '50.00', '50.00'],
		['Refund', '50.00', '50.00'],
		['Card', '50.00', '0.00'],
		['Out', '50.00', '-50.00'],
		['In', '50.00', '50.00'],
		['Set aside', '-50.00', '-50.00'],
		['Taken back', '50.00', '50.00'],
		['Work trip', '-50.00', '-50.00']
	]);
	expect(figures(false).at(-1)).toEqual(['Work trip', '-50.00', '0.00']);
});

it('includes everything that matches, with no limit, in the order asked for', () => {
	for (let i = 0; i < 205; i++) add(`Snack ${i}`, { category: 'Grocery' });
	add('Fuel', { category: 'Car', date: '2027-02-01' });
	expect(lines()).toHaveLength(207);
	expect(lines({ text: 'snack' })).toHaveLength(206);
	expect(lines({ oldestFirst: false })[1]).toContain('Fuel');
	expect(lines({ text: 'nothing' })).toHaveLength(1);
});
