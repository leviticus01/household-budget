import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import * as schema from './schema.ts';

export type Db = ReturnType<typeof openDatabase>;

/** Opens the SQLite file, creating it and its folder if needed. */
export function openDatabase(file: string) {
	mkdirSync(path.dirname(file), { recursive: true });
	const client = new Database(file);
	client.pragma('journal_mode = WAL');
	client.pragma('foreign_keys = ON');
	return drizzle({ client, schema });
}
