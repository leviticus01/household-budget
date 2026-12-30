import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { accounts, transactions, users } from '../db/schema.ts';
import { useTestDatabase } from '../test-db.ts';
import { deleteAccount, isAccountUsed, setAccountActive } from './accounts.ts';
import { deleteCategory, listCategories, setCategoryActive } from './categories.ts';
import {
	createExpected,
	deleteExpected,
	discardExpected,
	enterExpected,
	findExpectedFor,
	getExpectedMonth,
	getExpectedYear,
	listExpected,
	listWaiting,
	markExpected,
	restoreExpected,
	updateExpected,
	type ExpectedInput
} from './expected.ts';
import { getMonthSummary } from './month.ts';
import { createTransaction, deleteTransaction } from './transactions.ts';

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

const input = (changes: Partial<ExpectedInput> = {}): ExpectedInput => ({
	description: ' Car  insurance ',
	amountCents: 180_00,
	categoryId: category('Car'),
	accountId: account('Maple'),
	toAccountId: null,
	frequency: 'monthly',
	nextDate: '2027-02-01',
	otherDay: null,
	endDate: '',
	...changes
});

function add(changes: Partial<ExpectedInput> = {}): number {
	const result = createExpected(context.db, input(changes), TODAY);
	if (!result.ok) throw new Error(JSON.stringify(result));
	return result.id;
}

const waiting = () => listWaiting(context.db, TODAY).map(({ date }) => date);
const list = () => listExpected(context.db, TODAY);

function errorsOf(changes: Partial<ExpectedInput>) {
	const result = createExpected(context.db, input(changes), TODAY);
	return result.ok || result.reason === 'not_found' ? {} : result.errors;
}

describe('the list', () => {
	it('saves one, with the names and next date to show', () => {
		add();
		expect(list()).toMatchObject([
			{
				description: 'Car insurance',
				categoryName: 'Car',
				accountName: 'Maple',
				nextDate: '2027-02-01'
			}
		]);
	});

	it.each([
		[{ amountCents: null }, 'amountCents'],
		[{ amountCents: -5_00 }, 'amountCents'],
		[{ description: ' ' }, 'description'],
		[{ categoryId: null }, 'categoryId'],
		[{ accountId: null }, 'accountId'],
		[{ frequency: 'hourly' }, 'frequency'],
		[{ nextDate: '2027-02-30' }, 'nextDate'],
		[{ nextDate: '2027-01-02' }, 'nextDate'],
		[{ endDate: '2027-01-31' }, 'endDate'],
		[{ endDate: 'soon' }, 'endDate'],
		[{ frequency: 'twice_monthly' }, 'otherDay'],
		[{ frequency: 'twice_monthly', otherDay: 32 }, 'otherDay'],
		[{ frequency: 'twice_monthly', otherDay: 1 }, 'otherDay']
	] as const)('refuses %o', (changes, field) => {
		expect(Object.keys(errorsOf(changes))).toEqual([field]);
		expect(list()).toEqual([]);
	});

	it('follows the rules for accounts', () => {
		expect(errorsOf({ categoryId: category('Transfers') })).toHaveProperty('toAccountId');
		expect(errorsOf({ accountId: account('Harbor HSA') })).toHaveProperty('accountId');
	});

	it('keeps the usual day when only the amount changes in a short month', () => {
		const id = add({ nextDate: '2027-01-31' });
		discardExpected(context.db, id, '2027-01-31');
		expect(list()[0].nextDate).toBe('2027-02-28');
		updateExpected(context.db, id, input({ nextDate: '2027-02-28', amountCents: 200_00 }), TODAY);
		expect(list()[0]).toMatchObject({ firstDate: '2027-01-31', amountCents: 200_00 });
	});

	it('starts a changed schedule from its new next date', () => {
		const id = add();
		updateExpected(context.db, id, input({ nextDate: '2027-02-10', frequency: 'annual' }), TODAY);
		expect(waiting()).toEqual([]);
		expect(list()[0]).toMatchObject({ firstDate: '2027-02-10', frequency: 'annual' });
	});

	it('can still change the amount of one that has been waiting for a long time', () => {
		const id = add();
		const result = updateExpected(context.db, id, input({ amountCents: 1_00 }), '2027-06-15');
		expect(result.ok).toBe(true);
	});

	it('says when one no longer exists', () => {
		const id = add();
		expect(deleteExpected(context.db, id)).toBe('Car insurance');
		expect(deleteExpected(context.db, id)).toBeNull();
		expect(updateExpected(context.db, id, input(), TODAY)).toMatchObject({ reason: 'not_found' });
	});
});

describe('dates that have arrived', () => {
	it('wait until they are entered, once', () => {
		const id = add({ nextDate: '2027-01-03' });
		expect(waiting()).toEqual(['2027-01-03', '2027-02-03']);
		const result = enterExpected(context.db, id, '2027-01-03', alex);
		expect(result.ok).toBe(true);
		expect(waiting()).toEqual(['2027-02-03']);
		expect(enterExpected(context.db, id, '2027-01-03', alex)).toMatchObject({
			reason: 'not_open'
		});
		expect(context.db.select().from(transactions).all()).toMatchObject([
			{ date: '2027-01-03', amountCents: 180_00, description: 'Car insurance', createdBy: alex }
		]);
	});

	it('can be entered with changes, and stay open when those are refused', () => {
		const id = add();
		const changed = {
			...input(),
			date: '2027-02-02',
			amountCents: 175_50,
			notes: null,
			reimbursed: false,
			pending: true
		};
		const refused = { ...changed, amountCents: null };
		expect(enterExpected(context.db, id, '2027-02-01', alex, refused).ok).toBe(false);
		expect(waiting()).toEqual(['2027-02-01']);
		expect(enterExpected(context.db, id, '2027-02-01', alex, changed).ok).toBe(true);
		expect(waiting()).toEqual([]);
		expect(context.db.select().from(transactions).all()).toMatchObject([
			{ date: '2027-02-02', amountCents: 175_50, pending: true }
		]);
	});

	it('open again when the transaction is deleted', () => {
		const id = add();
		const result = enterExpected(context.db, id, '2027-02-01', alex);
		if (result.ok) deleteTransaction(context.db, result.id);
		expect(waiting()).toEqual(['2027-02-01']);
	});

	it('can be discarded and put back', () => {
		const id = add();
		expect(discardExpected(context.db, id, '2027-02-01')).toBe('Car insurance');
		expect(discardExpected(context.db, id, '2027-02-01')).toBeNull();
		expect(waiting()).toEqual([]);
		expect(list()[0]).toMatchObject({ nextDate: '2027-03-01', discarded: ['2027-02-01'] });
		expect(restoreExpected(context.db, id, '2027-02-01')).toBe(true);
		expect(restoreExpected(context.db, id, '2027-02-01')).toBe(false);
		expect(waiting()).toEqual(['2027-02-01']);
	});

	it('refuse a date that is not on the schedule', () => {
		const id = add();
		for (const date of ['2027-02-02', 'today', '']) {
			expect(discardExpected(context.db, id, date)).toBeNull();
		}
	});

	it('leave the transactions when the expected one is deleted', () => {
		const id = add();
		enterExpected(context.db, id, '2027-02-01', alex);
		deleteExpected(context.db, id);
		expect(context.db.select().from(transactions).all()).toHaveLength(1);
	});
});

describe('matching', () => {
	const enter = (amountCents = 185_00) => {
		const result = createTransaction(
			context.db,
			{
				...input({ description: 'Insurer', amountCents }),
				date: '2027-01-30',
				notes: null,
				reimbursed: false,
				pending: false
			},
			alex
		);
		if (!result.ok) throw new Error('refused');
		return result.id;
	};

	it('finds a date up to a week ahead, and marks it only when told to', () => {
		const id = add();
		const paid = enter();
		expect(findExpectedFor(context.db, paid)).toMatchObject({ date: '2027-02-01' });
		expect(waiting()).toEqual(['2027-02-01']);
		expect(markExpected(context.db, paid, id, '2027-03-01')).toBeNull();
		expect(markExpected(context.db, paid, id, '2027-02-01')).not.toBeNull();
		expect(waiting()).toEqual([]);
		expect(findExpectedFor(context.db, paid)).toBeNull();
	});

	it('finds nothing for another amount and description', () => {
		add();
		expect(findExpectedFor(context.db, enter(90_00))).toBeNull();
		expect(findExpectedFor(context.db, 9999)).toBeNull();
	});
});

describe('expected figures', () => {
	const carIn = (summary: { expenses: { category: { name: string }; actualCents: number }[] }) =>
		summary.expenses.find((r) => r.category.name === 'Car')!.actualCents;

	it('count open dates in their own month, and leave the real figures alone', () => {
		add();
		const february = { year: 2027, month: 2 };
		const expected = getExpectedMonth(context.db, february, TODAY, alex);
		expect(carIn(expected.summary)).toBe(180_00);
		expect(expected.hasOpen).toBe(true);
		expect(carIn(getMonthSummary(context.db, february, TODAY, alex))).toBe(0);
		const january = getExpectedMonth(context.db, { year: 2027, month: 1 }, TODAY, alex);
		expect(january.hasOpen).toBe(false);
	});

	it('cover the rest of the year, and no other', () => {
		add();
		const { summary } = getExpectedYear(context.db, 2027, TODAY, alex);
		const car = summary.expenses.find((r) => r.category.name === 'Car')!;
		expect(car.months.map((m) => m.actualCents)).toEqual([
			0,
			...Array.from({ length: 11 }, () => 180_00)
		]);
		expect(getExpectedYear(context.db, 2026, TODAY, alex).hasOpen).toBe(false);
	});
});

it('keeps the categories and accounts it uses', () => {
	const id = add();
	const [car, maple] = [category('Car'), account('Maple')];
	expect(isAccountUsed(context.db, maple)).toBe(true);
	for (const refused of [
		setCategoryActive(context.db, car, false),
		deleteCategory(context.db, car),
		setAccountActive(context.db, maple, false),
		deleteAccount(context.db, maple)
	]) {
		expect(refused).toEqual({ ok: false, reason: 'used' });
	}
	deleteExpected(context.db, id);
	expect(setCategoryActive(context.db, car, false).ok).toBe(true);
	expect(deleteAccount(context.db, maple).ok).toBe(true);
});
