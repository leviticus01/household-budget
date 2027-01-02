import Database from 'better-sqlite3';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { hashPassword } from '../auth/passwords.ts';
import { copyDatabase } from '../db/backup.ts';

/**
 * A copy of the whole database to download, without anything that helps someone sign in: there are
 * no sessions, and every password is replaced by a random one nobody knows. Once restored, each
 * person needs a new one from `npm run user:password`.
 */
export async function exportDatabase(file: string): Promise<Buffer<ArrayBuffer>> {
	const unknownPassword = await hashPassword(randomBytes(32).toString('base64url'));
	const folder = mkdtempSync(path.join(tmpdir(), 'budget-export-'));
	try {
		const target = path.join(folder, 'budget.db');
		await copyDatabase(file, target);
		const copy = new Database(target, { fileMustExist: true });
		try {
			copy.prepare('delete from sessions').run();
			copy.prepare('update users set password_hash = ?').run(unknownPassword);
			// Deleted and replaced values stay readable inside the file until it is written again
			copy.exec('vacuum');
		} finally {
			copy.close();
		}
		return readFileSync(target);
	} finally {
		rmSync(folder, { recursive: true, force: true });
	}
}
