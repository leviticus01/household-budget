import { existsSync, mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { backUpDatabase } from './backup.ts';
import { loadDevDatabase, newestBackup } from './load-dev.ts';
import { accounts } from './schema.ts';
import { setUpDatabase } from './setup.ts';

let folder: string;
let devFile: string;
let backup: string;

/** Opens a database, adds an account with this name, and leaves it open. */
function openWithAccount(file: string, name: string) {
	const db = setUpDatabase(file);
	db.insert(accounts).values({ name, type: 'checking' }).run();
	return db;
}

function accountNames(file: string): string[] {
	const db = setUpDatabase(file);
	const names = db.select({ name: accounts.name }).from(accounts).all();
	db.$client.close();
	return names.map(({ name }) => name);
}

beforeEach(async () => {
	folder = mkdtempSync(path.join(tmpdir(), 'budget-load-test-'));
	devFile = path.join(folder, 'dev', 'budget.db');
	const real = openWithAccount(path.join(folder, 'real.db'), 'Real');
	backup = (await backUpDatabase(path.join(folder, 'real.db'), folder, new Date())).file;
	real.$client.close();
});

afterEach(() => rmSync(folder, { recursive: true, force: true }));

describe('newestBackup', () => {
	it('goes by the time in the name, and ignores other files', () => {
		const backups = path.join(folder, 'backups');
		mkdirSync(backups);
		for (const name of [
			'budget-2027-01-10T083000Z.db',
			'budget-2027-01-09T083000Z.db',
			'budget-2027-01-11T083000Z.db.partial',
			'budget-old.db'
		]) {
			writeFileSync(path.join(backups, name), '');
		}
		expect(newestBackup(backups)).toBe(path.join(backups, 'budget-2027-01-10T083000Z.db'));
	});

	it('says so when there are none', () => {
		expect(() => newestBackup(path.join(folder, 'missing'))).toThrow('no backups');
	});
});

describe('loadDevDatabase', () => {
	it('creates the development database when there is none', async () => {
		expect(await loadDevDatabase(backup, devFile)).toBe(0);
		expect(statSync(devFile).mode & 0o777).toBe(0o600);
		expect(accountNames(devFile)).toContain('Real');
	});

	it('replaces one left with a write-ahead log, and keeps the backup', async () => {
		openWithAccount(devFile, 'Test').$client.close();
		// As after a crash: the log is still there, though nothing has the database open
		writeFileSync(`${devFile}-wal`, '');

		await loadDevDatabase(backup, devFile);

		expect(existsSync(`${devFile}-wal`)).toBe(false);
		const names = accountNames(devFile);
		expect(names).toContain('Real');
		expect(names).not.toContain('Test');
		expect(existsSync(backup)).toBe(true);
	});

	it('refuses while the development database is open', async () => {
		const dev = openWithAccount(devFile, 'Test');
		await expect(loadDevDatabase(backup, devFile)).rejects.toThrow('is in use');
		dev.$client.close();
		expect(accountNames(devFile)).toContain('Test');
	});

	it('keeps the development data when the backup is missing or damaged', async () => {
		openWithAccount(devFile, 'Test').$client.close();
		const damaged = path.join(folder, 'damaged.db');
		writeFileSync(damaged, 'not a database');

		await expect(loadDevDatabase(path.join(folder, 'none.db'), devFile)).rejects.toThrow(
			'There is no backup'
		);
		await expect(loadDevDatabase(damaged, devFile)).rejects.toThrow('not a database');
		expect(accountNames(devFile)).toContain('Test');
	});
});
