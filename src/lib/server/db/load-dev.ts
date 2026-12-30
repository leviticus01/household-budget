import Database from 'better-sqlite3';
import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { copyDatabase, listBackups } from './backup.ts';

/** The newest backup in a folder, going by the time in its name. */
export function newestBackup(folder: string): string {
	const newest = existsSync(folder) ? listBackups(folder).at(-1) : undefined;
	if (!newest) {
		throw new Error(
			`There are no backups in ${folder}. Copy them from the server first, as the README describes.`
		);
	}
	return path.join(folder, newest);
}

/**
 * Replaces the development database with a copy of a backup, which stays as it is. Refuses while
 * anything has the development database open. Returns how many transactions the copy holds.
 */
export async function loadDevDatabase(backup: string, devFile: string): Promise<number> {
	if (!existsSync(backup)) throw new Error(`There is no backup at ${backup}.`);
	if (existsSync(devFile)) closeWriteAheadLog(devFile);
	mkdirSync(path.dirname(devFile), { recursive: true, mode: 0o700 });
	return copyDatabase(backup, devFile);
}

/**
 * Folds -wal and -shm back into the file, because leaving them beside a different database can
 * damage it. SQLite allows this only when no one else has the database open.
 */
function closeWriteAheadLog(file: string): void {
	const db = new Database(file, { fileMustExist: true, timeout: 500 });
	try {
		db.pragma('journal_mode = DELETE');
	} catch (error) {
		if (error instanceof Database.SqliteError && error.code.startsWith('SQLITE_BUSY')) {
			throw new Error(`${file} is in use. Stop the development server, then try again.`, {
				cause: error
			});
		}
		throw error;
	} finally {
		db.close();
	}
}
