import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { accounts, categories, expectedOutcomes, transactions, users } from '../db/schema.ts';
import { useTestDatabase } from '../test-db.ts';
import { deleteCategory, listCategories, setCategoryActive } from './categories.ts';
import {
	createExpected,
	deleteExpected,
	discardExpected,
	enterExpected,
	listWaiting,
	markExpected
} from './expected.ts';
import {
	createTransaction,
	deleteTransaction,
	setFlag,
	updateTransaction,
	type TransactionInput
} from './transactions.ts';
import { snapshotOf, undoChange, type Change } from './undo.ts';

const context = useTestDatabase();
const TODAY = '2027-02-03';
let alex: number;

beforeEach(() => {
	alex = context.db
		.insert(users)
		.values({ username: 'alex', displayName: 'Alex', passwordHash: 'unused' })
		.returning({ id: users.id })
		.get().id;
});

const account = (name: string) =>
	context.db.select().from(accounts).where(eq(accounts.name, name)).get()!.id;
const category = (name: string) => listCategories(context.db).find((c) => c.name === name)!.id;
const input = (changes: Partial<TransactionInput> = {}): TransactionInput => ({
	date: '2027-02-01',
	amountCents: 12_50,
	description: 'Lunch',
	categoryId: category('Misc'),
	accountId: account('Maple'),
	toAccountId: null,
	notes: 'A note',
	reimbursed: false,
	pending: false,
	...changes
});
function add(changes: Partial<TransactionInput> = {}): number {
	const result = createTransaction(context.db, input(changes), alex);
	if (!result.ok) throw new Error(JSON.stringify(result));
	return result.id;
}
function addExpected(): number {
	const { description, amountCents, categoryId, accountId, toAccountId } = input();
	const result = createExpected(
		context.db,
		{
			...{ description, amountCents, categoryId, accountId, toAccountId },
			frequency: 'monthly',
			nextDate: '2027-02-01',
			otherDay: null,
			endDate: ''
		},
		TODAY
	);
	if (!result.ok) throw new Error(JSON.stringify(result));
	return result.id;
}

const stored = (id: number) =>
	context.db.select().from(transactions).where(eq(transactions.id, id)).get();
const waiting = () => listWaiting(context.db, TODAY).map(({ date }) => date);
const undo = (change: Change) => undoChange(context.db, change);

/** Does something to a transaction, and returns what undoing it needs. */
function watch(id: number, action: () => unknown): Change {
	const before = snapshotOf(context.db, id);
	action();
	return { kind: 'transaction', before, after: snapshotOf(context.db, id) };
}
const added = (id: number): Change => ({
	kind: 'transaction',
	before: null,
	after: snapshotOf(context.db, id)
});
const edit = (id: number, changes: Partial<TransactionInput>) =>
	updateTransaction(context.db, id, input(changes));
/** As if it had been saved a while ago, so that saving it again is sure to have another time. */
const age = (id: number) =>
	context.db
		.update(transactions)
		.set({ updatedAt: new Date('2027-01-01T00:00:00Z') })
		.where(eq(transactions.id, id))
		.run();

const CHANGED = { ok: false, reason: 'changed' };
const UNUSABLE = { ok: false, reason: 'unusable' };

describe('undoing', () => {
	it('removes what was added', () => {
		const id = add();
		expect(undo(added(id))).toMatchObject({ ok: true, message: '“Lunch” removed again.' });
		expect(stored(id)).toBeUndefined();
	});

	it('puts back every field of an edit, and who entered it', () => {
		const id = add();
		age(id);
		const before = stored(id);
		const change = watch(id, () =>
			edit(id, { description: 'Dinner', amountCents: -5_00, notes: null, pending: true })
		);
		expect(stored(id)!.description).toBe('Dinner');
		expect(undo(change)).toMatchObject({ ok: true, transactionId: id });
		expect(stored(id)).toEqual(before);
	});

	it('puts back a deleted one under its own id, which is still never used again', () => {
		const id = add();
		const before = stored(id);
		const change = watch(id, () => deleteTransaction(context.db, id));
		const next = add();
		expect(undo(change)).toMatchObject({ ok: true, message: '“Lunch” put back.' });
		expect(stored(id)).toEqual(before);
		expect(add()).toBe(next + 1);
	});

	it('puts back a tick', () => {
		const id = add({ pending: true });
		const change = watch(id, () => setFlag(context.db, id, 'pending', false));
		expect(undo(change).ok).toBe(true);
		expect(stored(id)!.pending).toBe(true);
	});

	it('works once', () => {
		const id = add();
		const change = watch(id, () => deleteTransaction(context.db, id));
		expect(undo(change).ok).toBe(true);
		expect(undo(change)).toEqual(CHANGED);
	});
});

describe('undoing is refused, changing nothing,', () => {
	it('once the same transaction has been saved again', () => {
		const id = add();
		age(id);
		const wasAdded = added(id);
		const wasEdited = watch(id, () => edit(id, { description: 'Dinner' }));
		context.db
			.update(transactions)
			.set({ notes: 'From someone else' })
			.where(eq(transactions.id, id))
			.run();
		const now = stored(id);
		expect(undo(wasAdded)).toEqual(CHANGED);
		expect(undo(wasEdited)).toEqual(CHANGED);
		expect(stored(id)).toEqual(now);
	});

	it('once it has been deleted', () => {
		const id = add();
		const change = watch(id, () => edit(id, { description: 'Dinner' }));
		deleteTransaction(context.db, id);
		expect(undo(change)).toEqual(CHANGED);
		expect(stored(id)).toBeUndefined();
	});

	it('when its category is gone or means something else now', () => {
		const create = (name: string) =>
			context.db
				.insert(categories)
				.values({ name, kind: 'expense', countsTowardTotals: true })
				.returning({ id: categories.id })
				.get().id;
		const [gone, turned] = [create('Gone'), create('Turned')];
		const [a, b] = [add({ categoryId: gone }), add({ categoryId: turned })];
		const first = watch(a, () => deleteTransaction(context.db, a));
		const second = watch(b, () => deleteTransaction(context.db, b));
		deleteCategory(context.db, gone);
		context.db.update(categories).set({ kind: 'income' }).where(eq(categories.id, turned)).run();
		expect(undo(first)).toEqual(UNUSABLE);
		expect(undo(second)).toEqual(UNUSABLE);
		expect(context.db.select().from(transactions).all()).toEqual([]);
	});

	it('but not when its category was only archived', () => {
		const id = add();
		const change = watch(id, () => deleteTransaction(context.db, id));
		setCategoryActive(context.db, category('Misc'), false);
		expect(undo(change).ok).toBe(true);
	});
});

describe('undoing something about an expected transaction', () => {
	function enter(expectedId: number): number {
		const result = enterExpected(context.db, expectedId, '2027-02-01', alex);
		if (!result.ok) throw new Error(JSON.stringify(result));
		return result.id;
	}

	it('opens the date again, whether it was entered, marked or discarded', () => {
		const expectedId = addExpected();
		undo(added(enter(expectedId)));
		expect(waiting()).toEqual(['2027-02-01']);

		const id = add();
		const marked = watch(id, () => markExpected(context.db, id, expectedId, '2027-02-01'));
		expect(waiting()).toEqual([]);
		expect(undo(marked).ok).toBe(true);
		expect(waiting()).toEqual(['2027-02-01']);
		expect(stored(id)).toBeDefined();

		const description = discardExpected(context.db, expectedId, '2027-02-01')!;
		const discarded: Change = { kind: 'discard', expectedId, date: '2027-02-01', description };
		expect(undo(discarded)).toMatchObject({ ok: true, message: '“Lunch” put back.' });
		expect(waiting()).toEqual(['2027-02-01']);
		expect(undo(discarded)).toEqual(CHANGED);
	});

	it('closes the date again with a deleted transaction, unless it was dealt with since', () => {
		const expectedId = addExpected();
		const id = enter(expectedId);
		const change = watch(id, () => deleteTransaction(context.db, id));
		expect(waiting()).toEqual(['2027-02-01']);
		discardExpected(context.db, expectedId, '2027-02-01');
		expect(undo(change)).toEqual(CHANGED);
		expect(stored(id)).toBeUndefined();

		context.db.delete(expectedOutcomes).run();
		expect(undo(change).ok).toBe(true);
		expect(waiting()).toEqual([]);
	});

	it('puts back a transaction whose expected one is gone', () => {
		const expectedId = addExpected();
		const id = enter(expectedId);
		const change = watch(id, () => deleteTransaction(context.db, id));
		deleteExpected(context.db, expectedId);
		expect(undo(change).ok).toBe(true);
		expect(stored(id)).toBeDefined();
	});
});
