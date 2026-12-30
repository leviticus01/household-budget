import Database from 'better-sqlite3';
import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	rmSync,
	statSync,
	writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { backUpDatabase } from './backup.ts';
import type { Db } from './connection.ts';
import { accounts } from './schema.ts';
import { setUpDatabase } from './setup.ts';

let folder: string;
let file: string;
let backups: string;
let db: Db;

beforeEach(() => {
	folder = mkdtempSync(path.join(tmpdir(), 'budget-backup-test-'));
	file = path.join(folder, 'budget.db');
	backups = path.join(folder, 'backups');
	db = setUpDatabase(file);
});

afterEach(() => {
	db.$client.close();
	rmSync(folder, { recursive: true, force: true });
});

const at = (day: number) => new Date(Date.UTC(2027, 0, day, 8, 30));

describe('backUpDatabase', () => {
	it('copies what an open database has just saved, as one private file', async () => {
		// Still open, so this row is in the write-ahead log and not yet in budget.db itself
		db.insert(accounts).values({ name: 'Just added', type: 'checking' }).run();

		const backup = await backUpDatabase(file, backups, at(5));

		expect(readdirSync(backups)).toEqual(['budget-2027-01-05T083000Z.db']);
		expect(statSync(backup.file).mode & 0o777).toBe(0o600);
		const copy = new Database(backup.file, { readonly: true });
		const names = copy.prepare('select name from accounts').pluck().all();
		copy.close();
		expect(names).toContain('Just added');
	});

	it('makes a backup the app can start from without seeding it again', async () => {
		db.delete(accounts).run();
		const backup = await backUpDatabase(file, backups, at(5));

		const restored = setUpDatabase(backup.file);
		const rows = restored.select().from(accounts).all();
		restored.$client.close();
		expect(rows).toEqual([]);
	});

	it('keeps the newest backups and never deletes other files', async () => {
		mkdirSync(backups);
		const other = ['budget-2026-12-22-before-november.db', 'notes.txt'];
		for (const name of other) writeFileSync(path.join(backups, name), '');

		for (const day of [1, 2, 3, 4]) await backUpDatabase(file, backups, at(day), 2);

		expect(readdirSync(backups).sort()).toEqual(
			[...other, 'budget-2027-01-03T083000Z.db', 'budget-2027-01-04T083000Z.db'].sort()
		);
	});

	it('refuses a missing database instead of creating an empty one', async () => {
		const missing = path.join(folder, 'missing.db');
		await expect(backUpDatabase(missing, backups, at(1))).rejects.toThrow('no database');
		expect(existsSync(missing)).toBe(false);
	});

	it('keeps older backups and leaves nothing half-made when a backup fails', async () => {
		await backUpDatabase(file, backups, at(1), 1);
		const damaged = path.join(folder, 'damaged.db');
		writeFileSync(damaged, 'not a database'.repeat(500));

		await expect(backUpDatabase(damaged, backups, at(2), 1)).rejects.toThrow();
		expect(readdirSync(backups)).toEqual(['budget-2027-01-01T083000Z.db']);
	});
});
