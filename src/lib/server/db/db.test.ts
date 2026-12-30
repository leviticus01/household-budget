import { and, eq, type SQL } from 'drizzle-orm';
import type { SQLiteTable } from 'drizzle-orm/sqlite-core';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { summarizeMonth } from '#lib/domain/month.ts';
import { openDatabase, type Db } from './connection.ts';
import { runMigrations } from './migrate.ts';
import {
	accounts,
	budgetOverrides,
	budgets,
	categories,
	sessions,
	startingBalances,
	transactions,
	users
} from './schema.ts';
import { seedIfNew, STARTER_SET } from './seed.ts';
import { TEST_HOUSEHOLD } from '../../../../tests/household.ts';
import { setUpDatabase } from './setup.ts';

const MIGRATIONS = path.resolve('drizzle');

let folder: string;
let file: string;
let db: Db;

beforeEach(() => {
	folder = mkdtempSync(path.join(tmpdir(), 'budget-test-'));
	file = path.join(folder, 'data', 'budget.db');
	db = setUpDatabase(file, TEST_HOUSEHOLD);
});

afterEach(() => {
	db.$client.close();
	rmSync(folder, { recursive: true, force: true });
});

function restart() {
	db.$client.close();
	db = setUpDatabase(file, TEST_HOUSEHOLD);
}

function count(from: Db, table: SQLiteTable, where?: SQL): number {
	return from.select().from(table).where(where).all().length;
}

function categoryId(kind: typeof categories.$inferSelect.kind, name: string): number {
	const row = db
		.select()
		.from(categories)
		.where(and(eq(categories.kind, kind), eq(categories.name, name)))
		.get();
	if (!row) throw new Error(`No ${kind} category ${name}`);
	return row.id;
}

function accountId(name: string): number {
	const row = db.select().from(accounts).where(eq(accounts.name, name)).get();
	if (!row) throw new Error(`No account ${name}`);
	return row.id;
}

function addUser(username = 'sam'): number {
	return db
		.insert(users)
		.values({ username, displayName: 'Sam', passwordHash: 'x' })
		.returning({ id: users.id })
		.get().id;
}

/** A valid $50 grocery purchase, with any fields replaced. */
function transaction(
	createdBy: number,
	changes: Partial<typeof transactions.$inferInsert> = {}
): typeof transactions.$inferInsert {
	return {
		date: '2027-01-15',
		amountCents: 50_00,
		description: 'Test',
		categoryId: categoryId('expense', 'Grocery'),
		accountId: accountId('Northbank'),
		createdBy,
		...changes
	};
}

describe('connection and migrations', () => {
	it('creates the folder and file, in WAL mode with foreign keys on', () => {
		expect(existsSync(file)).toBe(true);
		expect(db.$client.pragma('journal_mode', { simple: true })).toBe('wal');
		expect(db.$client.pragma('foreign_keys', { simple: true })).toBe(1);
	});

	it('creates every table and index', () => {
		const names = (type: string) =>
			db.$client
				.prepare(
					`select name from sqlite_master where type = ? and name not like 'sqlite_%' and name not like '\\_\\_%' escape '\\' order by name`
				)
				.pluck()
				.all(type);

		expect(names('table')).toEqual([
			'accounts',
			'audit_items',
			'audits',
			'budget_overrides',
			'budgets',
			'categories',
			'category_positions',
			'expected_outcomes',
			'expected_transactions',
			'page_sections',
			'running_total_starts',
			'sessions',
			'starting_balances',
			'transactions',
			'user_preferences',
			'users',
			'year_sections'
		]);
		expect(names('index')).toEqual(
			expect.arrayContaining([
				'transactions_account_date_idx',
				'transactions_account_external_id_unique',
				'transactions_category_date_idx',
				'transactions_date_idx',
				'transactions_to_account_date_idx'
			])
		);
	});

	it('applies each migration once', () => {
		const applied = () =>
			db.$client.prepare('select count(*) from __drizzle_migrations').pluck().get();
		const before = applied();
		restart();
		expect(before).toBeGreaterThan(0);
		expect(applied()).toBe(before);
	});

	describe('with a later migration', () => {
		let changed: string;

		function addMigration(sql: string) {
			changed = path.join(folder, 'drizzle');
			cpSync(MIGRATIONS, changed, { recursive: true });
			const journalFile = path.join(changed, 'meta', '_journal.json');
			const journal = JSON.parse(readFileSync(journalFile, 'utf8')) as { entries: object[] };
			journal.entries.push({
				idx: journal.entries.length,
				version: '6',
				when: Date.UTC(2100, 0, 1),
				tag: '9999_test',
				breakpoints: true
			});
			writeFileSync(journalFile, JSON.stringify(journal));
			writeFileSync(path.join(changed, '9999_test.sql'), sql);
		}

		it('keeps referencing rows when a migration rebuilds their parent table', () => {
			const before = db.select().from(budgets).all();
			addMigration(
				[
					'CREATE TABLE new_categories (id integer PRIMARY KEY NOT NULL, name text NOT NULL, kind text NOT NULL, counts_toward_totals integer NOT NULL, sort_order integer NOT NULL, active integer NOT NULL);',
					'INSERT INTO new_categories SELECT * FROM categories;',
					'DROP TABLE categories;',
					'ALTER TABLE new_categories RENAME TO categories;'
				].join('--> statement-breakpoint\n')
			);
			runMigrations(db, changed);

			expect(before.length).toBeGreaterThan(0);
			expect(db.select().from(budgets).all()).toEqual(before);
			expect(db.$client.pragma('foreign_keys', { simple: true })).toBe(1);
		});

		it('refuses to continue when a migration leaves broken references', () => {
			addMigration(`DELETE FROM categories WHERE name = 'Grocery';`);
			expect(() => runMigrations(db, changed)).toThrow(/broken references/);
			expect(db.$client.pragma('foreign_keys', { simple: true })).toBe(1);
		});

		it('rolls back a migration that fails partway', () => {
			addMigration(
				'CREATE TABLE half_done (id integer);--> statement-breakpoint\nINSERT INTO missing VALUES (1);'
			);
			expect(() => runMigrations(db, changed)).toThrow();
			expect(
				db.$client.prepare(`select 1 from sqlite_master where name = 'half_done'`).get()
			).toBeUndefined();
		});
	});
});

describe('seed', () => {
	it('gives a new database the starter accounts and categories, in order, without budgets', () => {
		const fresh = setUpDatabase(path.join(folder, 'fresh.db'));
		try {
			const names = (rows: { name: string }[]) => rows.map(({ name }) => name);
			const added = fresh.select().from(categories).orderBy(categories.sortOrder).all();
			expect(names(fresh.select().from(accounts).orderBy(accounts.sortOrder).all())).toEqual(
				names(STARTER_SET.accounts)
			);
			expect(names(added)).toEqual(names(STARTER_SET.categories));
			expect(names(added.filter((category) => !category.countsTowardTotals))).toEqual([
				'Transfers',
				'Card payments',
				'Reimbursable'
			]);
			expect(count(fresh, budgets)).toBe(0);
		} finally {
			fresh.$client.close();
		}
	});

	it('gives the starter set an account for every kind of category', () => {
		const types = STARTER_SET.accounts.map((account) => account.type);
		expect(types).toEqual(expect.arrayContaining(['checking', 'credit', 'external']));
	});

	it('adds budgets when a set has them', () => {
		const data = {
			accounts: db.select().from(accounts).all(),
			categories: db.select().from(categories).all(),
			budgets: db.select().from(budgets).all(),
			overrides: db.select().from(budgetOverrides).all(),
			transactions: db.select().from(transactions).all()
		};
		const summary = summarizeMonth(data, { year: 2027, month: 1 }, '2026-12-31');
		// $4,500 of set amounts and 10% of planned income
		expect(summary.expenseTotals.plannedCents).toBe(5_000_00);
		expect(summary.incomeTotals.plannedCents).toBe(5_000_00);
	});

	it('adds no users, transactions or balances', () => {
		expect(count(db, users)).toBe(0);
		expect(count(db, transactions)).toBe(0);
		expect(count(db, startingBalances)).toBe(0);
	});

	it('does not run again on a second start, even after seeded rows are changed or deleted', () => {
		db.delete(categories).where(eq(categories.name, 'Travel')).run();
		db.update(accounts).set({ name: 'Everyday' }).where(eq(accounts.name, 'Northbank')).run();
		const before = [db.select().from(categories).all(), db.select().from(accounts).all()];
		restart();
		expect([db.select().from(categories).all(), db.select().from(accounts).all()]).toEqual(before);
	});

	it('does not bring anything back when every seeded row was deleted', () => {
		db.delete(categories).run();
		db.delete(accounts).run();
		restart();
		expect(count(db, categories)).toBe(0);
		expect(count(db, accounts)).toBe(0);
	});

	it('leaves nothing behind when interrupted, and finishes on the next start', () => {
		const other = openDatabase(path.join(folder, 'interrupted.db'));
		try {
			runMigrations(other, MIGRATIONS);
			other.$client.exec(
				`create trigger fail before insert on categories when new.name = 'Paycheck' begin select raise(abort, 'power cut'); end`
			);
			expect(() => seedIfNew(other)).toThrow();
			expect(count(other, accounts)).toBe(0);

			other.$client.exec('drop trigger fail');
			expect(seedIfNew(other)).toBe(true);
			expect(seedIfNew(other)).toBe(false);
			expect(count(other, accounts)).toBe(STARTER_SET.accounts.length);
		} finally {
			other.$client.close();
		}
	});
});

describe('constraints', () => {
	let user: number;
	beforeEach(() => {
		user = addUser();
	});

	const add = (changes: Partial<typeof transactions.$inferInsert> = {}) =>
		db.insert(transactions).values(transaction(user, changes)).returning().get();

	it('fills in transaction defaults', () => {
		const row = add();
		expect(row).toMatchObject({ source: 'manual', reimbursed: false, toAccountId: null });
		expect(Math.abs(row.createdAt.getTime() - Date.now())).toBeLessThan(60_000);
	});

	it('updates updated_at but not created_at when a transaction changes', () => {
		const old = new Date('2027-01-01T00:00:00Z');
		const { id } = add({ createdAt: old, updatedAt: old });
		const row = db
			.update(transactions)
			.set({ notes: 'x' })
			.where(eq(transactions.id, id))
			.returning()
			.get();
		expect(row.createdAt).toEqual(old);
		expect(row.updatedAt).not.toEqual(old);
	});

	it.each(['2027-1-5', '2027-02-29', '2027-13-01', '01/05/2027', '2027-01-05T10:00', '', 'now'])(
		'rejects the date %j',
		(date) => {
			expect(() => add({ date })).toThrow();
		}
	);

	it('accepts a leap day', () => {
		expect(add({ date: '2028-02-29' }).date).toBe('2028-02-29');
	});

	it('rejects fractional cents', () => {
		expect(() => add({ amountCents: 12.5 })).toThrow(/CHECK/);
	});

	it('accepts negative amounts as money back, but not for transfers', () => {
		expect(add({ amountCents: -50_00 }).amountCents).toBe(-50_00);
		const transfer = {
			categoryId: categoryId('card_payment', 'CC payments'),
			toAccountId: accountId('Maple')
		};
		expect(add(transfer).toAccountId).toBe(accountId('Maple'));
		expect(() => add({ ...transfer, amountCents: -50_00 })).toThrow(/CHECK/);
		expect(() => add({ ...transfer, amountCents: 0 })).toThrow(/CHECK/);
	});

	it('rejects a transfer to the same account', () => {
		expect(() => add({ toAccountId: accountId('Northbank') })).toThrow(/CHECK/);
	});

	it('keeps external ids unique per account, and allows many without one', () => {
		add({ externalId: 'a1' });
		add({ externalId: 'a1', accountId: accountId('Maple') });
		add();
		add();
		expect(() => add({ externalId: 'a1' })).toThrow(/UNIQUE/);
	});

	it('rejects unknown accounts, categories and users', () => {
		expect(() => add({ accountId: 999 })).toThrow(/FOREIGN KEY/);
		expect(() => add({ toAccountId: 999 })).toThrow(/FOREIGN KEY/);
		expect(() => add({ categoryId: 999 })).toThrow(/FOREIGN KEY/);
		expect(() => add({ createdBy: 999 })).toThrow(/FOREIGN KEY/);
	});

	it('refuses to delete a category or account that has transactions, in either account column', () => {
		add({ categoryId: categoryId('transfer', 'Transfers'), toAccountId: accountId('Maple') });
		const remove = (name: string) => db.delete(accounts).where(eq(accounts.name, name)).run();
		expect(() => remove('Northbank')).toThrow(/FOREIGN KEY/);
		expect(() => remove('Maple')).toThrow(/FOREIGN KEY/);
		expect(() => db.delete(categories).where(eq(categories.name, 'Transfers')).run()).toThrow(
			/FOREIGN KEY/
		);
	});

	it('deletes the budgets, overrides and balances of an unused category or account', () => {
		const travel = categoryId('expense', 'Travel');
		const voyager = accountId('Voyager');
		db.insert(budgetOverrides)
			.values({ year: 2027, month: 6, categoryId: travel, amountCents: 1 })
			.run();
		db.insert(startingBalances)
			.values({ accountId: voyager, year: 2027, month: 1, balanceCents: -100, updatedBy: user })
			.run();
		db.delete(categories).where(eq(categories.id, travel)).run();
		db.delete(accounts).where(eq(accounts.id, voyager)).run();
		expect(count(db, budgets, eq(budgets.categoryId, travel))).toBe(0);
		expect(count(db, budgetOverrides)).toBe(0);
		expect(count(db, startingBalances)).toBe(0);
	});

	it('allows the same category name in different kinds only', () => {
		const insert = (kind: 'expense' | 'transfer') =>
			db.insert(categories).values({ name: 'Grocery', kind, countsTowardTotals: false }).run();
		expect(() => insert('transfer')).not.toThrow();
		expect(() => insert('expense')).toThrow(/UNIQUE/);
	});

	it('never lets a transfer category count toward totals', () => {
		expect(() =>
			db
				.insert(categories)
				.values({ name: 'MOVES', kind: 'transfer', countsTowardTotals: true })
				.run()
		).toThrow(/CHECK/);
	});

	it.each([
		{ rule: 'fixed' as const },
		{ rule: 'fixed' as const, percentBp: 1000 },
		{ rule: 'fixed' as const, amountCents: 100, percentBp: 1000 },
		{ rule: 'fixed' as const, amountCents: -1 },
		{ rule: 'fixed' as const, amountCents: 1.5 },
		{ rule: 'percent_of_income' as const },
		{ rule: 'percent_of_income' as const, amountCents: 100 },
		{ rule: 'percent_of_income' as const, percentBp: 10_001 },
		{ rule: 'percent_of_income' as const, percentBp: -1 },
		{ rule: 'other' as 'fixed', amountCents: 100 }
	])('rejects the budget $rule, amount $amountCents, percent $percentBp', (budget) => {
		expect(() =>
			db
				.insert(budgets)
				.values({ year: 2028, categoryId: categoryId('expense', 'Car'), ...budget })
				.run()
		).toThrow(/CHECK/);
	});

	it('allows one budget per category and year', () => {
		const insert = (year: number) =>
			db
				.insert(budgets)
				.values({ year, categoryId: categoryId('expense', 'Car'), rule: 'fixed', amountCents: 1 })
				.run();
		expect(() => insert(2028)).not.toThrow();
		expect(() => insert(2027)).toThrow(/UNIQUE/);
	});

	it('allows one override per category and month, with a valid month and amount', () => {
		const insert = (month: number, amountCents = 100) =>
			db
				.insert(budgetOverrides)
				.values({ year: 2027, month, categoryId: categoryId('expense', 'Car'), amountCents })
				.run();
		insert(1);
		expect(() => insert(1)).toThrow(/UNIQUE/);
		expect(() => insert(0)).toThrow(/CHECK/);
		expect(() => insert(13)).toThrow(/CHECK/);
		expect(() => insert(2, -1)).toThrow(/CHECK/);
	});

	it.each([
		{},
		{ amountCents: 100, percentBp: 1000 },
		{ percentBp: 10_001 },
		{ percentBp: -1 },
		{ percentBp: 10.5 }
	])('rejects the monthly budget %j', (plan) => {
		const values = { year: 2027, month: 1, categoryId: categoryId('expense', 'Car'), ...plan };
		expect(() => db.insert(budgetOverrides).values(values).run()).toThrow(/CHECK/);
	});

	it('allows one starting balance per account and month, negative for debt', () => {
		const insert = (month: number, balanceCents = -500_00) =>
			db
				.insert(startingBalances)
				.values({
					accountId: accountId('Maple'),
					year: 2027,
					month,
					balanceCents,
					updatedBy: user
				})
				.run();
		insert(1);
		expect(() => insert(1)).toThrow(/UNIQUE/);
		expect(() => insert(13)).toThrow(/CHECK/);
		expect(() => insert(2, 0.5)).toThrow(/CHECK/);
	});

	it('keeps usernames unique and removes sessions with their user', () => {
		expect(() => addUser()).toThrow(/UNIQUE/);
		db.insert(sessions).values({ tokenHash: 'h', userId: user, expiresAt: new Date() }).run();
		db.delete(users).where(eq(users.id, user)).run();
		expect(count(db, sessions)).toBe(0);
	});
});
