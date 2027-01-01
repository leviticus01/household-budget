import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { deleteUser } from '../auth/users.ts';
import { accounts, categories, transactions, users } from '../db/schema.ts';
import { useTestDatabase } from '../test-db.ts';
import { listCategories } from './categories.ts';
import {
	countTransactions,
	createTransaction,
	deleteTransaction,
	findRepaidBy,
	listTransactionMonths,
	listPeople,
	listTransactions,
	setFlag,
	suggestDescriptions,
	totalTransactions,
	updateTransaction,
	type SaveResult,
	type TransactionInput
} from './transactions.ts';

const context = useTestDatabase();
let alex: number;
let sam: number;

beforeEach(() => {
	[alex, sam] = ['alex', 'sam'].map(
		(username) =>
			context.db
				.insert(users)
				.values({ username, displayName: username, passwordHash: 'unused' })
				.returning({ id: users.id })
				.get().id
	);
});

const account = (name: string) =>
	context.db.select().from(accounts).where(eq(accounts.name, name)).get()!.id;

const category = (name: string, kind = 'expense') =>
	listCategories(context.db).find((c) => c.name === name && c.kind === kind)!.id;

function groceries(changes: Partial<TransactionInput> = {}): TransactionInput {
	return {
		date: '2027-01-05',
		amountCents: 50_00,
		description: 'Corner shop',
		categoryId: category('Grocery'),
		accountId: account('Northbank'),
		toAccountId: null,
		notes: null,
		reimbursed: false,
		pending: false,
		...changes
	};
}

function cardPayment(changes: Partial<TransactionInput> = {}): TransactionInput {
	return groceries({
		description: 'Pay Maple',
		categoryId: category('CC payments', 'card_payment'),
		toAccountId: account('Maple'),
		...changes
	});
}

function add(input: TransactionInput): number {
	const result = createTransaction(context.db, input, alex);
	if (!result.ok) throw new Error(JSON.stringify(result));
	return result.id;
}

const rowCount = () => context.db.select().from(transactions).all().length;

const stored = (id: number) =>
	context.db.select().from(transactions).where(eq(transactions.id, id)).get();

const refusedFields = (result: SaveResult) =>
	!result.ok && result.reason === 'invalid' ? Object.keys(result.errors) : [];

/** The fields refused when adding. The database must be left as it was. */
function refused(input: TransactionInput): string[] {
	const before = rowCount();
	const result = createTransaction(context.db, input, alex);
	expect(rowCount()).toBe(before);
	return refusedFields(result);
}

describe('fields every transaction needs', () => {
	it('saves a tidy row and who entered it', () => {
		const id = add(groceries({ description: '  Corner   shop ', notes: '  ' }));
		expect(stored(id)).toMatchObject({
			...groceries(),
			createdBy: alex,
			source: 'manual',
			externalId: null
		});
	});

	it.each(['', '2027-02-29', '1/5/2027', '0027-01-05'])('refuses the date %j', (date) => {
		expect(refused(groceries({ date }))).toEqual(['date']);
	});

	it.each([null, 0, 12.5, NaN, 99_999_999_999])('refuses the amount %j', (amountCents) => {
		expect(refused(groceries({ amountCents }))).toEqual(['amountCents']);
	});

	it('refuses a missing or overlong description, and overlong notes', () => {
		expect(refused(groceries({ description: '   ' }))).toEqual(['description']);
		expect(refused(groceries({ description: 'x'.repeat(201) }))).toEqual(['description']);
		expect(refused(groceries({ notes: 'x'.repeat(2001) }))).toEqual(['notes']);
	});

	it('refuses a missing or unknown category or account', () => {
		for (const id of [null, 9999]) {
			expect(refused(groceries({ categoryId: id }))).toEqual(['categoryId']);
			expect(refused(groceries({ accountId: id }))).toEqual(['accountId']);
		}
	});

	it('reports every problem at once', () => {
		const input = groceries({ date: '', amountCents: null, description: '', accountId: null });
		expect(refused(input).sort()).toEqual(['accountId', 'amountCents', 'date', 'description']);
	});
});

describe('rules that depend on the kind of category', () => {
	it.each([
		['Transfers', 'transfer'],
		['CC payments', 'card_payment'],
		['Savings', 'saving'],
		['Investments', 'saving']
	])('%s needs a different account to go to', (name, kind) => {
		const categoryId = category(name, kind);
		expect(refused(cardPayment({ categoryId, toAccountId: null }))).toEqual(['toAccountId']);
		expect(refused(cardPayment({ categoryId, toAccountId: 9999 }))).toEqual(['toAccountId']);
		expect(refused(cardPayment({ categoryId, toAccountId: account('Northbank') }))).toEqual([
			'toAccountId'
		]);
	});

	it('a card payment is one row with both accounts', () => {
		const id = add(cardPayment());
		expect(rowCount()).toBe(1);
		expect(stored(id)).toMatchObject({
			accountId: account('Northbank'),
			toAccountId: account('Maple'),
			amountCents: 50_00
		});
	});

	it("a transfer can't be money back", () => {
		expect(refused(cardPayment({ amountCents: -50_00 }))).toEqual(['amountCents']);
	});

	describe('external accounts', () => {
		const IRA = 'Northbank IRA: Alex';
		const HSA = 'Harbor HSA';
		const move = (name: string, kind: string, from: string, to: string) =>
			groceries({
				categoryId: category(name, kind),
				accountId: account(from),
				toAccountId: account(to)
			});

		it.each([
			['Transfers', 'transfer', 'Northbank', 'Maple'],
			['Transfers', 'transfer', 'Northbank', IRA],
			['Transfers', 'transfer', IRA, 'Northbank'],
			['Savings', 'saving', 'Northbank', HSA],
			['Investments', 'saving', IRA, 'Northbank']
		])('%s (%s) can go from %s to %s', (...parts) => {
			expect(add(move(...parts))).toBeGreaterThan(0);
		});

		it.each([
			['Transfers', 'transfer', IRA, HSA, 'toAccountId'],
			['Savings', 'saving', 'Northbank', 'Maple', 'toAccountId'],
			['Savings', 'saving', IRA, HSA, 'toAccountId'],
			['CC payments', 'card_payment', 'Northbank', IRA, 'toAccountId'],
			['CC payments', 'card_payment', IRA, 'Maple', 'accountId']
		])('%s (%s) cannot go from %s to %s', (name, kind, from, to, field) => {
			expect(refused(move(name, kind, from, to))).toEqual([field]);
		});

		it('cannot pay for things or receive income', () => {
			const accountId = account(IRA);
			expect(refused(groceries({ accountId }))).toEqual(['accountId']);
			const pay = category('Salary', 'income');
			expect(refused(groceries({ categoryId: pay, accountId }))).toEqual(['accountId']);
			expect(refused(groceries({ categoryId: category('Reimbursable'), accountId }))).toEqual([
				'accountId'
			]);
		});
	});

	it('expenses and income refuse a second account', () => {
		const toAccountId = account('Maple');
		expect(refused(groceries({ toAccountId }))).toEqual(['toAccountId']);
		const pay = category('Salary', 'income');
		expect(refused(groceries({ categoryId: pay, toAccountId }))).toEqual(['toAccountId']);
	});

	it('expenses and income can be money back', () => {
		expect(stored(add(groceries({ amountCents: -20_00 })))?.amountCents).toBe(-20_00);
		const pay = category('Salary', 'income');
		expect(stored(add(groceries({ categoryId: pay, amountCents: -1 })))?.amountCents).toBe(-1);
	});

	it('only an expense in Reimbursable can be ticked as reimbursed', () => {
		const categoryId = category('Reimbursable');
		expect(stored(add(groceries({ categoryId, reimbursed: true })))?.reimbursed).toBe(true);

		expect(refused(groceries({ reimbursed: true }))).toEqual(['reimbursed']);
		expect(refused(cardPayment({ reimbursed: true }))).toEqual(['reimbursed']);
		const pay = category('Salary', 'income');
		expect(refused(groceries({ categoryId: pay, reimbursed: true }))).toEqual(['reimbursed']);
		// The repayment itself
		expect(refused(groceries({ categoryId, amountCents: -1, reimbursed: true }))).toEqual([
			'reimbursed'
		]);
	});

	it('any transaction can be pending, until it is edited', () => {
		const pay = category('Salary', 'income');
		for (const input of [
			groceries({ pending: true }),
			groceries({ amountCents: -20_00, pending: true }),
			groceries({ categoryId: pay, pending: true }),
			groceries({ categoryId: category('Reimbursable'), reimbursed: true, pending: true }),
			cardPayment({ pending: true })
		]) {
			const id = add(input);
			expect(stored(id)).toMatchObject(input);
			expect(updateTransaction(context.db, id, { ...input, pending: false }).ok).toBe(true);
			expect(stored(id)).toMatchObject({ ...input, pending: false });
		}
	});

	it('the same rules apply when editing', () => {
		const id = add(groceries());
		const result = updateTransaction(context.db, id, cardPayment({ toAccountId: null }));
		expect(refusedFields(result)).toEqual(['toAccountId']);
		expect(stored(id)).toMatchObject(groceries());
	});
});

describe('archived accounts and categories', () => {
	const archive = (table: typeof accounts | typeof categories, id: number) =>
		context.db.update(table).set({ active: false }).where(eq(table.id, id)).run();

	it("can't be used for a new transaction", () => {
		archive(accounts, account('Maple'));
		archive(categories, category('Grocery'));
		expect(refused(groceries())).toEqual(['categoryId']);
		expect(refused(cardPayment())).toEqual(['toAccountId']);
		expect(
			refused(groceries({ categoryId: category('Car'), accountId: account('Maple') }))
		).toEqual(['accountId']);
	});

	it('can be kept, but not newly chosen, when editing', () => {
		const old = add(groceries({ accountId: account('Maple') }));
		const other = add(groceries({ categoryId: category('Car') }));
		archive(accounts, account('Maple'));
		archive(categories, category('Grocery'));

		const changed = groceries({ accountId: account('Maple'), amountCents: 1 });
		expect(updateTransaction(context.db, old, changed)).toEqual({ ok: true, id: old });
		expect(refusedFields(updateTransaction(context.db, other, changed)).sort()).toEqual([
			'accountId',
			'categoryId'
		]);
	});
});

describe('editing and deleting', () => {
	it('keeps who entered it, and updates when it changed', () => {
		const id = add(groceries());
		context.db
			.update(transactions)
			.set({ createdBy: sam, updatedAt: new Date(0) })
			.where(eq(transactions.id, id))
			.run();

		expect(updateTransaction(context.db, id, cardPayment({ notes: 'January' })).ok).toBe(true);
		expect(stored(id)).toMatchObject({ ...cardPayment(), notes: 'January', createdBy: sam });
		expect(stored(id)?.updatedAt.getTime()).toBeGreaterThan(0);
	});

	it('says when a transaction is already gone', () => {
		const id = add(groceries());
		expect(deleteTransaction(context.db, id)).toBe(true);
		expect(deleteTransaction(context.db, id)).toBe(false);
		expect(updateTransaction(context.db, id, groceries())).toEqual({
			ok: false,
			reason: 'not_found'
		});
	});

	it("never gives a deleted transaction's id to a later one, so an old edit form can't change it", () => {
		const deleted = add(groceries({ description: 'Deleted' }));
		deleteTransaction(context.db, deleted);
		const later = add(groceries({ description: 'Later' }));
		expect(later).toBeGreaterThan(deleted);

		const before = stored(later);
		expect(updateTransaction(context.db, deleted, groceries({ description: 'Stale' }))).toEqual({
			ok: false,
			reason: 'not_found'
		});
		expect(stored(later)).toEqual(before);
	});
});

describe('listTransactions', () => {
	const find = (filters: Parameters<typeof listTransactions>[1], limit = 100) =>
		listTransactions(context.db, filters, limit).rows.map((row) => row.description);

	beforeEach(() => {
		add(groceries({ description: 'December', date: '2026-12-31' }));
		add(groceries({ description: 'First', date: '2027-01-01' }));
		add(groceries({ description: '100% juice', date: '2027-01-31', notes: 'From the_market' }));
		add(cardPayment({ description: 'Payment', date: '2027-01-31' }));
		add(groceries({ description: 'February', date: '2027-02-01', accountId: account('Maple') }));
	});

	it('shows the newest first, with names', () => {
		expect(find({})).toEqual(['February', 'Payment', '100% juice', 'First', 'December']);
		expect(listTransactions(context.db, {}, 100).rows[1]).toMatchObject({
			categoryName: 'CC payments',
			kind: 'card_payment',
			accountName: 'Northbank',
			toAccountName: 'Maple'
		});
	});

	it('filters by month, including its first and last day', () => {
		expect(find({ month: { year: 2027, month: 1 } })).toEqual(['Payment', '100% juice', 'First']);
	});

	it('finds a transfer under both of its accounts', () => {
		expect(find({ accountIds: [account('Maple')] })).toEqual(['February', 'Payment']);
		expect(find({ accountIds: [account('Northbank')] })).toContain('Payment');
	});

	it('filters by category', () => {
		expect(find({ categoryIds: [category('CC payments', 'card_payment')] })).toEqual(['Payment']);
	});

	it('searches descriptions and notes, ignoring case, with no wildcards', () => {
		expect(find({ text: 'JUICE' })).toEqual(['100% juice']);
		expect(find({ text: 'the_m' })).toEqual(['100% juice']);
		expect(find({ text: '%' })).toEqual(['100% juice']);
		expect(find({ text: '_' })).toEqual(['100% juice']);
		expect(find({ text: '\\' })).toEqual([]);
	});

	it('combines filters', () => {
		const month = { year: 2027, month: 1 };
		expect(find({ month, accountIds: [account('Maple')], text: 'pay' })).toEqual(['Payment']);
		expect(find({ month, accountIds: [account('Maple')], text: 'juice' })).toEqual([]);
	});

	it('filters by the size of the amount, either way', () => {
		add(groceries({ description: 'Refund', amountCents: -80_00, date: '2027-02-02' }));
		expect(find({ minCents: 50_01 })).toEqual(['Refund']);
		expect(find({ minCents: 80_00, maxCents: 80_00 })).toEqual(['Refund']);
		expect(find({ maxCents: 50_00 })).toHaveLength(5);
		expect(find({ maxCents: 0 })).toEqual([]);
	});

	it('starts from a date, and can put the oldest first', () => {
		expect(find({ from: '2027-01-31' })).toEqual(['February', 'Payment', '100% juice']);
		expect(find({ from: '2027-01-31', sort: 'oldest' })).toEqual([
			'100% juice',
			'Payment',
			'February'
		]);
	});

	it('covers a range of dates, including its first and last day', () => {
		expect(find({ from: '2026-12-31', to: '2027-01-01' })).toEqual(['First', 'December']);
		expect(find({ to: '2026-12-31' })).toEqual(['December']);
		expect(find({ from: '2027-01-01', to: '2026-12-31' })).toEqual([]);
	});

	it('finds what is pending, reimbursed and still owed', () => {
		const categoryId = category('Reimbursable');
		const date = '2027-02-02';
		add(groceries({ description: 'Pending', pending: true, date }));
		add(groceries({ description: 'Owed', categoryId, date }));
		add(groceries({ description: 'Paid back', categoryId, reimbursed: true, date }));
		add(groceries({ description: 'Repayment', categoryId, amountCents: -50_00, date }));
		add(groceries({ description: 'Both', categoryId, pending: true, date }));
		expect(find({ pending: true })).toEqual(['Both', 'Pending']);
		expect(find({ pending: false })).not.toContain('Pending');
		expect(find({ reimbursed: true })).toEqual(['Paid back']);
		expect(find({ reimbursed: false })).toEqual(['Both', 'Owed']);
		expect(find({ isToDo: true })).toEqual(['Both', 'Owed', 'Pending']);
		expect(countTransactions(context.db, { isToDo: true })).toBe(3);
	});

	it('finds any of several categories, accounts and people', () => {
		const payments = category('CC payments', 'card_payment');
		expect(find({ categoryIds: [payments, groceries().categoryId!] })).toHaveLength(5);
		expect(find({ accountIds: [account('Maple'), account('Northbank')] })).toHaveLength(5);
		const id = add(groceries({ description: 'By Sam', date: '2027-02-02' }));
		context.db.update(transactions).set({ createdBy: sam }).where(eq(transactions.id, id)).run();
		expect(find({ addedByIds: [sam] })).toEqual(['By Sam']);
		expect(find({ addedByIds: [sam, 9999] })).toEqual(['By Sam']);
		expect(listPeople(context.db).map(({ name }) => name)).toEqual(['alex', 'sam']);
	});

	it('finds any of several flags, or none of them', () => {
		const categoryId = category('Reimbursable');
		const date = '2027-02-02';
		add(groceries({ description: 'Pending', pending: true, date }));
		add(groceries({ description: 'Owed', categoryId, date }));
		add(groceries({ description: 'Paid back', categoryId, reimbursed: true, date }));
		add(groceries({ description: 'Refund', amountCents: -5_00, date }));
		expect(find({ flags: ['pending'] })).toEqual(['Pending']);
		expect(find({ flags: ['pending', 'back'] })).toEqual(['Refund', 'Pending']);
		expect(find({ flags: ['owed', 'reimbursed'] })).toEqual(['Paid back', 'Owed']);
		expect(find({ flags: ['none'], from: date })).toEqual(['Owed']);
	});

	it('looks in descriptions or notes alone', () => {
		expect(find({ description: 'market' })).toEqual([]);
		expect(find({ notes: 'MARKET' })).toEqual(['100% juice']);
	});

	it('sorts by any column, with the newest first among equals', () => {
		add(groceries({ description: 'apple', amountCents: -90_00, date: '2026-12-01' }));
		expect(find({ sort: 'largest' })[0]).toBe('apple');
		expect(find({ sort: 'smallest' }).at(-1)).toBe('apple');
		expect(find({ sort: 'description' }).slice(0, 3)).toEqual(['100% juice', 'apple', 'December']);
		expect(find({ sort: 'category' })[0]).toBe('Payment');
		expect(find({ sort: 'account' })[0]).toBe('February');
		expect(find({ sort: 'flags' })[0]).toBe('apple');
		expect(find({ sort: 'flags-last' })).toEqual([
			'February',
			'Payment',
			'100% juice',
			'First',
			'December',
			'apple'
		]);
		// Those without notes are last either way
		expect(find({ sort: 'notes' })[0]).toBe('100% juice');
		expect(find({ sort: 'notes-z' })[0]).toBe('100% juice');
	});

	it('adds up what came in and went out, and leaves out moves', () => {
		add(groceries({ description: 'Refund', amountCents: -5_00, date: '2027-02-02' }));
		const month = { year: 2027, month: 2 };
		const spent = listTransactions(context.db, { month }).rows.find((r) => r.amountCents > 0)!;
		expect(totalTransactions(context.db, { month })).toEqual({
			inCents: 5_00,
			outCents: spent.amountCents
		});
		const payments = [category('CC payments', 'card_payment')];
		expect(totalTransactions(context.db, { categoryIds: payments })).toEqual({
			inCents: 0,
			outCents: 0
		});
	});

	it('limits the rows but counts them all', () => {
		const page = listTransactions(context.db, {}, 2);
		expect(page.rows).toHaveLength(2);
		expect(page.total).toBe(5);
	});

	it('lists the months in use', () => {
		expect(listTransactionMonths(context.db)).toEqual(['2027-02', '2027-01', '2026-12']);
	});
});

it('names who entered each transaction, even after they are deleted', async () => {
	add(groceries({ description: 'By Alex' }));
	const id = add(groceries({ description: 'By Sam' }));
	context.db.update(transactions).set({ createdBy: sam }).where(eq(transactions.id, id)).run();
	const names = () =>
		listTransactions(context.db, { sort: 'oldest' }).rows.map((row) => [
			row.description,
			row.addedBy
		]);
	const before = names();
	expect(before[0][1]).not.toBe(before[1][1]);

	const { username } = context.db.select().from(users).where(eq(users.id, sam)).get()!;
	expect(await deleteUser(context.db, username)).toMatchObject({ ok: true });
	expect(names()).toEqual(before);
});

describe('suggestDescriptions', () => {
	it('gives each description once, with the category it had last', () => {
		add(groceries({ description: 'Target' }));
		add(groceries({ description: 'Shell', categoryId: category('Car') }));
		// Entered later, though dated earlier
		add(groceries({ description: 'TARGET', categoryId: category('Health'), date: '2026-12-01' }));
		expect(suggestDescriptions(context.db)).toEqual([
			{ description: 'TARGET', categoryId: category('Health') },
			{ description: 'Shell', categoryId: category('Car') }
		]);
		expect(suggestDescriptions(context.db, 1)).toHaveLength(1);
	});
});

describe('setFlag', () => {
	it('changes one tick and nothing else', () => {
		const input = groceries({ categoryId: category('Reimbursable'), pending: true });
		const id = add(input);
		expect(setFlag(context.db, id, 'reimbursed', true)).toBe('Corner shop');
		expect(stored(id)).toMatchObject({ ...input, reimbursed: true });
		expect(setFlag(context.db, id, 'pending', false)).toBe('Corner shop');
		expect(stored(id)).toMatchObject({ ...input, reimbursed: true, pending: false });
		expect(setFlag(context.db, id, 'reimbursed', false)).toBe('Corner shop');
		expect(stored(id)).toMatchObject({ ...input, pending: false });
	});

	it('refuses to reimburse what can’t be, and anything already deleted', () => {
		const shop = add(groceries());
		const repayment = add(groceries({ categoryId: category('Reimbursable'), amountCents: -50_00 }));
		for (const id of [shop, repayment]) {
			expect(setFlag(context.db, id, 'reimbursed', true)).toBeNull();
			expect(stored(id)?.reimbursed).toBe(false);
		}
		expect(setFlag(context.db, 9999, 'pending', false)).toBeNull();
	});
});

describe('findRepaidBy', () => {
	it('finds what a saved repayment may have paid back, until it is ticked', () => {
		const owed = groceries({ categoryId: category('Reimbursable') });
		const later = add(owed);
		const earlier = add({ ...owed, date: '2025-03-01', accountId: account('Maple') });
		add({ ...owed, amountCents: 50_01 });
		add(groceries());
		const repayment = add({ ...owed, amountCents: -50_00 });
		const found = () => findRepaidBy(context.db, repayment).map(({ id }) => id);
		expect(found()).toEqual([earlier, later]);
		setFlag(context.db, earlier, 'reimbursed', true);
		expect(found()).toEqual([later]);
	});

	it('finds nothing for an expense, a refund elsewhere or a deleted transaction', () => {
		const owed = add(groceries({ categoryId: category('Reimbursable') }));
		const refund = add(groceries({ amountCents: -50_00 }));
		for (const id of [owed, refund, 9999]) expect(findRepaidBy(context.db, id)).toEqual([]);
	});
});
