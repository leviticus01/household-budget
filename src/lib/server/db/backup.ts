import Database from 'better-sqlite3';
import { chmodSync, existsSync, mkdirSync, readdirSync, renameSync, rmSync } from 'node:fs';
import path from 'node:path';

export const BACKUPS_TO_KEEP = 30;

// Only names this file makes. Anything else in the folder is never deleted.
const BACKUP_NAME = /^budget-\d{4}-\d{2}-\d{2}T\d{6}Z\.db$/;

/** The names of the backups in a folder, oldest first. */
export function listBackups(backupDir: string): string[] {
	return readdirSync(backupDir)
		.filter((name) => BACKUP_NAME.test(name))
		.sort();
}

/** UTC, so that sorting by name is sorting by age, even when the clocks go back. */
function backupName(now: Date): string {
	return `budget-${now.toISOString().slice(0, 19).replaceAll(':', '')}Z.db`;
}

/**
 * Copies the database while the app may be using it, checks the copy, then deletes the oldest
 * backups beyond `keep`. If anything fails, older backups are left alone.
 */
export async function backUpDatabase(
	file: string,
	backupDir: string,
	now: Date,
	keep = BACKUPS_TO_KEEP
): Promise<{ file: string; transactions: number; deleted: string[] }> {
	if (!Number.isInteger(keep) || keep < 1) throw new Error('Keep at least one backup.');
	if (!existsSync(file)) throw new Error(`There is no database at ${file}.`);
	mkdirSync(backupDir, { recursive: true, mode: 0o700 });

	const target = path.join(backupDir, backupName(now));
	if (existsSync(target)) throw new Error(`${target} already exists.`);
	const transactions = await copyDatabase(file, target);

	const deleted = listBackups(backupDir).slice(0, -keep);
	for (const name of deleted) rmSync(path.join(backupDir, name));
	return { file: target, transactions, deleted };
}

/**
 * Copies a database, even one in use, to a private file and checks it. Replaces `target`, but only
 * once the copy is complete. Returns how many transactions it holds.
 */
export async function copyDatabase(file: string, target: string): Promise<number> {
	const partial = `${target}.partial`;
	try {
		const source = new Database(file, { readonly: true, fileMustExist: true });
		try {
			await source.backup(partial);
		} finally {
			source.close();
		}
		// It holds password hashes as well as the household's finances
		chmodSync(partial, 0o600);
		const transactions = checkCopy(partial);
		renameSync(partial, target);
		return transactions;
	} catch (error) {
		for (const suffix of ['', '-journal', '-wal', '-shm']) {
			rmSync(partial + suffix, { force: true });
		}
		throw error;
	}
}

/** Throws if the copy is damaged. Returns how many transactions it holds. */
function checkCopy(file: string): number {
	const copy = new Database(file, { fileMustExist: true });
	try {
		// Leaves one self-contained file, without -wal and -shm beside it
		copy.pragma('journal_mode = DELETE');
		const result = copy.pragma('integrity_check', { simple: true });
		if (result !== 'ok') throw new Error(`The copy is damaged: ${String(result)}`);
		return copy.prepare('select count(*) from transactions').pluck().get() as number;
	} finally {
		copy.close();
	}
}
