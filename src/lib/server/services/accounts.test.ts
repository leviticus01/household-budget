import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { accounts, categories, transactions, users } from '../db/schema.ts';
import { useTestDatabase } from '../test-db.ts';
import {
	createAccount,
	deleteAccount,
	isAccountUsed,
	listAccountMonths,
	listAccounts,
	listAccountsForSettings,
	setAccountActive,
	updateAccount,
	type AccountInput
} from './accounts.ts';

const context = useTestDatabase();
let user: number;

beforeEach(() => {
	user = context.db
		.insert(users)
		.values({ username: 'alex', displayName: 'Alex', passwordHash: 'unused' })
		.returning({ id: users.id })
		.get().id;
});

const id = (name: string) => listAccounts(context.db).find((a) => a.name === name)!.id;
const stored = (accountId: number) =>
	context.db.select().from(accounts).where(eq(accounts.id, accountId)).get();
const input = (changes: Partial<AccountInput> = {}): AccountInput => ({
	name: 'Card',
	type: 'credit',
	provider: 'Union',
	ownerLabel: '',
	...changes
});

function addTransaction(from: string, to: string | null = null) {
	context.db
		.insert(transactions)
		.values({
			date: '2027-01-05',
			amountCents: 100,
			description: 'Test',
			categoryId: context.db.select().from(categories).get()!.id,
			accountId: id(from),
			toAccountId: to === null ? null : id(to),
			createdBy: user
		})
		.run();
}

describe('createAccount', () => {
	it('adds it last, with extra spaces removed and empty details left out', () => {
		const result = createAccount(context.db, input({ name: '  Card   X ' }));
		expect(result).toMatchObject({ ok: true, name: 'Card X' });
		expect(listAccounts(context.db).at(-1)).toMatchObject({
			name: 'Card X',
			type: 'credit',
			provider: 'Union',
			ownerLabel: null,
			active: true
		});
	});

	it.each([
		[{ name: '  ' }, 'name'],
		[{ name: 'x'.repeat(61) }, 'name'],
		[{ type: '' }, 'type'],
		[{ type: 'toString' }, 'type'],
		[{ provider: 'x'.repeat(61) }, 'provider'],
		[{ ownerLabel: 'x'.repeat(61) }, 'ownerLabel']
	])('refuses %j', (changes, field) => {
		const before = listAccounts(context.db);
		const result = createAccount(context.db, input(changes));
		expect(result).toMatchObject({ ok: false, reason: 'invalid' });
		expect(result).toHaveProperty(['errors', field]);
		expect(listAccounts(context.db)).toEqual(before);
	});
});

describe('updateAccount', () => {
	const change = (name: string, changes: Partial<AccountInput>) =>
		updateAccount(context.db, id(name), input({ name, ...changes }));

	it('renames an account and changes its details, used or not', () => {
		addTransaction('Maple');
		const maple = id('Maple');
		expect(change('Maple', { name: 'Maple Plus', ownerLabel: 'Sam' })).toMatchObject({ ok: true });
		expect(stored(maple)).toMatchObject({ name: 'Maple Plus', ownerLabel: 'Sam' });
	});

	it('changes to any type before the account is used', () => {
		expect(change('Maple', { type: 'external' })).toMatchObject({ ok: true });
		expect(stored(id('Maple'))).toMatchObject({ type: 'external' });
	});

	it('swaps only checking and savings once there are transactions', () => {
		addTransaction('Northbank', 'Maple');
		expect(change('Northbank', { type: 'savings' })).toMatchObject({ ok: true });
		expect(change('Northbank', { type: 'checking' })).toMatchObject({ ok: true });
		for (const type of ['credit', 'external']) {
			expect(change('Northbank', { type })).toHaveProperty('errors.type');
		}
		// Used only as the account money went to
		for (const type of ['checking', 'savings', 'external']) {
			expect(change('Maple', { type })).toHaveProperty('errors.type');
		}
		expect(stored(id('Maple'))).toMatchObject({ type: 'credit' });
	});

	it('says when the account no longer exists', () => {
		expect(updateAccount(context.db, 9999, input())).toEqual({ ok: false, reason: 'not_found' });
	});
});

it('archives and restores an account, keeping its transactions', () => {
	addTransaction('Maple');
	expect(setAccountActive(context.db, id('Maple'), false)).toEqual({ ok: true, name: 'Maple' });
	expect(stored(id('Maple'))?.active).toBe(false);
	expect(isAccountUsed(context.db, id('Maple'))).toBe(true);
	expect(setAccountActive(context.db, id('Maple'), true)).toEqual({ ok: true, name: 'Maple' });
	expect(stored(id('Maple'))?.active).toBe(true);
	expect(setAccountActive(context.db, 9999, false)).toEqual({ ok: false, reason: 'not_found' });
});

describe('deleteAccount', () => {
	it('deletes an unused account', () => {
		expect(deleteAccount(context.db, id('Northbank'))).toEqual({ ok: true, name: 'Northbank' });
		expect(listAccounts(context.db).map((a) => a.name)).not.toContain('Northbank');
	});

	it('refuses an account with a transaction in either column', () => {
		addTransaction('Northbank', 'Maple');
		for (const name of ['Northbank', 'Maple']) {
			expect(deleteAccount(context.db, id(name))).toEqual({ ok: false, reason: 'used' });
		}
	});

	it('says when it was already gone', () => {
		expect(deleteAccount(context.db, 9999)).toEqual({ ok: false, reason: 'not_found' });
	});

	it("never gives its id to a later account, so an old form can't change that one", () => {
		const add = (name: string) => {
			const result = createAccount(context.db, input({ name }));
			if (!result.ok) throw new Error(JSON.stringify(result));
			return result.id;
		};
		const deleted = add('Deleted');
		deleteAccount(context.db, deleted);
		const later = add('Later');
		expect(later).toBeGreaterThan(deleted);

		const before = listAccounts(context.db);
		const notFound = { ok: false, reason: 'not_found' };
		expect(updateAccount(context.db, deleted, input({ name: 'Stale' }))).toEqual(notFound);
		expect(setAccountActive(context.db, deleted, false)).toEqual({
			ok: false,
			reason: 'not_found'
		});
		expect(deleteAccount(context.db, deleted)).toEqual(notFound);
		expect(listAccounts(context.db)).toEqual(before);
	});
});

it("lists a month's money in and out for accounts in use, without external ones", () => {
	const payments = context.db
		.select()
		.from(categories)
		.where(eq(categories.kind, 'card_payment'))
		.get()!;
	context.db
		.insert(transactions)
		.values({
			date: '2027-01-31',
			amountCents: 75_00,
			description: 'Test',
			categoryId: payments.id,
			accountId: id('Northbank'),
			toAccountId: id('Maple'),
			createdBy: user
		})
		.run();
	setAccountActive(context.db, id('Cashback'), false);
	const rows = (month: number) => listAccountMonths(context.db, { year: 2027, month });
	const still = { moneyInCents: 0, moneyOutCents: 0 };
	expect(rows(1)).toEqual([
		{ id: id('Northbank'), name: 'Northbank', moneyInCents: 0, moneyOutCents: 75_00 },
		{ id: id('Bluebird'), name: 'Bluebird', ...still },
		{ id: id('Maple'), name: 'Maple', moneyInCents: 75_00, moneyOutCents: 0 },
		{ id: id('Skyline'), name: 'Skyline', ...still },
		{ id: id('Voyager'), name: 'Voyager', ...still }
	]);
	expect(rows(2)[0]).toMatchObject(still);
});

it('says in Settings which accounts are used', () => {
	addTransaction('Northbank', 'Maple');
	const used = listAccountsForSettings(context.db).filter((account) => account.isUsed);
	expect(used.map((account) => account.name)).toEqual(['Northbank', 'Maple']);
});
