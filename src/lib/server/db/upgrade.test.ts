import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { openDatabase, type Db } from './connection.ts';
import { runMigrations } from './migrate.ts';
import { openExistingDatabase, setUpDatabase } from './setup.ts';
import {
	budgetOverrides,
	pageSections,
	runningTotalStarts,
	userPreferences,
	users,
	yearSections
} from './schema.ts';

// Checks migrations on databases that already have data

let folder: string;
beforeEach(() => {
	folder = mkdtempSync(path.join(tmpdir(), 'budget-test-'));
});
afterEach(() => rmSync(folder, { recursive: true, force: true }));

/** Applies only the first `count` migrations. */
function migrateTo(db: Db, count: number) {
	const some = path.join(folder, `drizzle-${count}`);
	cpSync(path.resolve('drizzle'), some, { recursive: true });
	const journalFile = path.join(some, 'meta', '_journal.json');
	const journal = JSON.parse(readFileSync(journalFile, 'utf8')) as { entries: object[] };
	journal.entries.length = count;
	writeFileSync(journalFile, JSON.stringify(journal));
	runMigrations(db, some);
}

/** Opens a new database that has only the first `count` migrations. */
function databaseBefore(count: number): Db {
	const db = openDatabase(path.join(folder, 'old.db'));
	migrateTo(db, count);
	return db;
}

it('0005 keeps monthly amounts and card orders, with every card open', () => {
	const db = databaseBefore(5);
	try {
		db.$client.exec(`
			insert into users (username, display_name, password_hash) values ('a', 'A', 'x');
			insert into categories (name, kind, counts_toward_totals) values ('Food', 'expense', 1);
			insert into budget_overrides (year, month, category_id, amount_cents) values (2027, 3, 1, 5000);
			insert into page_sections (user_id, section, position) values (1, 'other', 1);
		`);
		runMigrations(db, path.resolve('drizzle'));
		expect(db.select().from(budgetOverrides).all()).toEqual([
			{ year: 2027, month: 3, categoryId: 1, amountCents: 5000, percentBp: null }
		]);
		expect(db.select().from(pageSections).all()).toEqual([
			{ userId: 1, section: 'other', position: 1, startsOpen: true }
		]);
	} finally {
		db.$client.close();
	}
});

it('0007 keeps every transaction, column, index, check and foreign key', () => {
	const db = databaseBefore(7);
	const client = db.$client;
	const all = (query: string) => client.prepare(query).all();
	const structure = () => ({
		columns: all(`select * from pragma_table_xinfo('transactions')`),
		foreignKeys: all(`select * from pragma_foreign_key_list('transactions')`),
		indexes: all(
			`select name, sql from sqlite_master where type = 'index' and tbl_name = 'transactions' order by name`
		),
		checks: (
			client
				.prepare(`select sql from sqlite_master where type = 'table' and name = 'transactions'`)
				.pluck()
				.get() as string
		).match(/CONSTRAINT .*/g)
	});
	try {
		client.exec(`
			insert into users (username, display_name, password_hash) values ('a', 'A', 'x'), ('b', 'B', 'x');
			insert into categories (name, kind, counts_toward_totals) values ('Food', 'expense', 1), ('Move', 'transfer', 0);
			insert into accounts (name, type) values ('Checking', 'checking'), ('Savings', 'savings');
			insert into transactions
				(id, date, amount_cents, description, category_id, account_id, to_account_id, notes,
					reimbursed, created_by, created_at, updated_at, external_id, source)
			values
				(3, '2027-01-05', -1250, 'Refund', 1, 1, null, null, 0, 1, 1000, 2000, null, 'manual'),
				(8, '2027-02-28', 9900, 'To savings', 2, 1, 2, 'A note', 1, 2, 3000, 4000, 'x1', 'csv');
		`);
		const rows = all('select * from transactions order by id');
		const before = structure();
		expect(rows).toHaveLength(2);
		expect(before.columns).toHaveLength(14);
		expect(before.foreignKeys).toHaveLength(4);
		expect(before.indexes).toHaveLength(5);
		expect(before.checks).toHaveLength(5);

		// Later migrations may add columns
		migrateTo(db, 8);

		expect(all('select * from transactions order by id')).toEqual(rows);
		expect(structure()).toEqual(before);

		// Ids carry on from the highest one there was, even after it is deleted
		const add = client
			.prepare(
				`insert into transactions (date, amount_cents, description, category_id, account_id, created_by)
				values ('2027-03-01', 100, 'New', 1, 1, 1) returning id`
			)
			.pluck();
		client.exec('delete from transactions where id = 8');
		expect(add.get()).toBe(9);
	} finally {
		client.close();
	}
});

it('0008 keeps accounts, categories and everything that refers to them', () => {
	const db = databaseBefore(8);
	const client = db.$client;
	const all = (query: string) => client.prepare(query).all();
	const tables = client
		.prepare(
			`select name from sqlite_master where type = 'table' and name not like 'sqlite_%'
			and name <> '__drizzle_migrations' order by name`
		)
		.pluck()
		.all() as string[];
	const rows = () => tables.map((table) => [table, all(`select * from ${table} order by 1, 2, 3`)]);
	const structure = () => ({
		tables: tables.map((table) => ({
			table,
			columns: all(`select * from pragma_table_xinfo('${table}')`),
			foreignKeys: all(`select * from pragma_foreign_key_list('${table}')`),
			indexes: all(`select * from pragma_index_list('${table}') order by name`)
		})),
		// Table definitions, apart from the change being made and how names are quoted
		sql: (
			client
				.prepare(`select sql from sqlite_master where sql is not null order by type, name`)
				.pluck()
				.all() as string[]
		)
			.filter((sql) => !sql.includes('sqlite_sequence'))
			.map((sql) => sql.replace(' AUTOINCREMENT', '').replace(/^CREATE TABLE ["`](\w+)["`]/, '$1'))
	});
	try {
		client.exec(`
			insert into users (username, display_name, password_hash) values ('a', 'A', 'x');
			insert into sessions (token_hash, user_id, expires_at) values ('t', 1, 1);
			insert into user_preferences values (1, 'dark', 'year', 0);
			insert into page_sections values (1, 'other', 1, 0);
			insert into accounts values
				(2, 'Checking', 'Bank', 'checking', 'Joint', 1, 4), (5, 'Old card', null, 'credit', null, 0, 1),
				(9, 'Unused', null, 'savings', null, 1, 2);
			insert into categories values
				(3, 'Food', 'expense', 1, 7, 1), (6, 'Payment', 'card_payment', 0, 2, 0),
				(11, 'Unused', 'expense', 1, 3, 1);
			insert into category_positions values (1, 3, 2), (1, 6, 1);
			insert into budgets values (4, 2027, 3, 'fixed', 5000, null);
			insert into budget_overrides values (2027, 3, 3, null, 1000);
			insert into starting_balances values (5, 2027, 1, -700, 'A note', 1, 1000);
			insert into transactions
				(id, date, amount_cents, description, category_id, account_id, to_account_id, created_by)
			values (8, '2027-01-05', 100, 'Lunch', 3, 2, null, 1), (12, '2027-01-06', 200, 'Pay', 6, 2, 5, 1);
		`);
		const rowsBefore = rows();
		const before = structure();
		// So that no table's rows go unchecked
		for (const [table, found] of rowsBefore) expect(found, String(table)).not.toHaveLength(0);

		// Later migrations may add columns
		migrateTo(db, 9);

		expect(rows()).toEqual(rowsBefore);
		expect(structure()).toEqual(before);

		// Ids carry on from the highest one there was, even after it is deleted
		client.exec('delete from accounts where id = 9; delete from categories where id = 11');
		const add = (sql: string) => client.prepare(`${sql} returning id`).pluck().get();
		expect(add(`insert into accounts (name, type) values ('New', 'savings')`)).toBe(10);
		expect(
			add(`insert into categories (name, kind, counts_toward_totals) values ('New', 'expense', 1)`)
		).toBe(12);
	} finally {
		client.close();
	}
});

it('0009 and later keep preferences, with the usual choice for each new one', () => {
	const db = databaseBefore(9);
	try {
		db.$client.exec(`
			insert into users (username, display_name, password_hash) values ('a', 'A', 'x'), ('b', 'B', 'x');
			insert into user_preferences values (1, 'dark', 'year', 0), (2, 'light', 'month', 1);
		`);
		runMigrations(db, path.resolve('drizzle'));
		expect(db.select().from(userPreferences).all()).toEqual([
			{
				userId: 1,
				theme: 'dark',
				homeScreen: 'year',
				expenseFigure: 'left',
				showCharts: false,
				showExtraStats: false,
				showRearrange: false,
				showReimbursableSwitch: false,
				showAddedBy: true,
				countReimbursable: true,
				showExpected: false
			},
			{
				userId: 2,
				theme: 'light',
				homeScreen: 'month',
				expenseFigure: 'left',
				showCharts: true,
				showExtraStats: true,
				showRearrange: true,
				showReimbursableSwitch: true,
				showAddedBy: true,
				countReimbursable: true,
				showExpected: false
			}
		]);
		expect(db.$client.pragma('foreign_key_check')).toEqual([]);
	} finally {
		db.$client.close();
	}
});

it('0012 keeps every transaction, none of them pending', () => {
	const db = databaseBefore(12);
	const client = db.$client;
	const all = (query: string) =>
		client.prepare(query).all() as Record<string, string | number | null>[];
	const indexes = () =>
		all(`select name, sql from sqlite_master where tbl_name = 'transactions' and type = 'index'`);
	try {
		client.exec(`
			insert into users (username, display_name, password_hash) values ('a', 'A', 'x');
			insert into categories (name, kind, counts_toward_totals) values ('Work', 'expense', 0);
			insert into accounts (name, type) values ('Checking', 'checking');
			insert into transactions
				(id, date, amount_cents, description, category_id, account_id, notes, reimbursed, created_by)
			values
				(3, '2027-01-05', -1250, 'Refund', 1, 1, null, 0, 1),
				(8, '2027-02-28', 9900, 'Trip', 1, 1, 'A note', 1, 1);
			delete from transactions where id = 8;
			insert into transactions
				(date, amount_cents, description, category_id, account_id, reimbursed, created_by)
			values ('2027-03-01', 100, 'Taxi', 1, 1, 1, 1);
		`);
		const rows = all('select * from transactions order by id');
		const before = indexes();
		runMigrations(db, path.resolve('drizzle'));

		expect(all('select * from transactions order by id')).toEqual(
			rows.map((row) => ({ ...row, pending: 0 }))
		);
		expect(rows.map((row) => row.id)).toEqual([3, 9]);
		expect(indexes()).toEqual(before);
		expect(() => client.exec('update transactions set pending = 2')).toThrow(/CHECK/);
	} finally {
		client.close();
	}
});

it("0013 keeps the order of the year's cards, with every card open", () => {
	const db = databaseBefore(13);
	try {
		db.$client.exec(`
			insert into users (username, display_name, password_hash) values ('a', 'A', 'x');
			insert into year_sections (user_id, section, position) values (1, 'monthly', 1), (1, 'chart', 2);
		`);
		runMigrations(db, path.resolve('drizzle'));
		expect(db.select().from(yearSections).orderBy(yearSections.position).all()).toEqual([
			{ userId: 1, section: 'monthly', position: 1, startsOpen: true },
			{ userId: 1, section: 'chart', position: 2, startsOpen: true }
		]);
		expect(() => db.$client.exec('update year_sections set starts_open = 2')).toThrow(/CHECK/);
	} finally {
		db.$client.close();
	}
});

it('0016 keeps starting balances, as entered by hand', () => {
	const db = databaseBefore(16);
	try {
		db.$client.exec(`
			insert into users (username, display_name, password_hash) values ('a', 'A', 'x');
			insert into running_total_starts (year, month, balance_cents, updated_by) values (2026, 12, -500, 1);
		`);
		runMigrations(db, path.resolve('drizzle'));
		expect(db.select().from(runningTotalStarts).all()).toMatchObject([
			{ year: 2026, month: 12, balanceCents: -500, auditDate: null, updatedBy: 1 }
		]);
		expect(() =>
			db.$client.exec(`update running_total_starts set audit_date = '2026-02-30'`)
		).toThrow(/CHECK/);
	} finally {
		db.$client.close();
	}
});

it('0017 keeps every user, none of them deleted', () => {
	const db = databaseBefore(17);
	try {
		db.$client.exec(`
			insert into users (username, display_name, password_hash, created_at)
			values ('a', 'A', 'x', 1000), ('b', 'B', 'y', 2000);
		`);
		const rows = db.$client.prepare('select * from users').all() as object[];
		expect(rows).toHaveLength(2);
		runMigrations(db, path.resolve('drizzle'));
		expect(db.$client.prepare('select * from users').all()).toEqual(
			rows.map((row) => ({ ...row, deleted_at: null }))
		);
		expect(db.select().from(users).all()).toMatchObject([{ deletedAt: null }, { deletedAt: null }]);
	} finally {
		db.$client.close();
	}
});

it('scripts refuse a database that still needs migrations, and leave it alone', () => {
	const file = path.join(folder, 'old.db');
	databaseBefore(17).$client.close();
	expect(() => openExistingDatabase(file)).toThrow('earlier version');
	expect(() => openExistingDatabase(file)).toThrow('earlier version');

	setUpDatabase(file).$client.close();
	const db = openExistingDatabase(file);
	expect(db.select().from(users).all()).toEqual([]);
	db.$client.close();
});
