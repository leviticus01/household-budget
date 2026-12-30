import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import type { Db } from './connection.ts';

/**
 * Applies any migrations the database doesn't have yet.
 *
 * SQLite changes some columns by rebuilding the table, and dropping the old copy would cascade to
 * the rows that reference it. Foreign keys can't be switched off inside the migrator's own
 * transaction, so they are off around it and every reference is checked before continuing.
 */
export function runMigrations(db: Db, migrationsFolder: string): void {
	const client = db.$client;
	client.pragma('foreign_keys = OFF');
	try {
		migrate(db, { migrationsFolder });
		const broken = client.pragma('foreign_key_check') as unknown[];
		if (broken.length > 0) {
			throw new Error(`Database has ${broken.length} broken references: ${JSON.stringify(broken)}`);
		}
	} finally {
		client.pragma('foreign_keys = ON');
	}
}
