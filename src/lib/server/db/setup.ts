import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { openDatabase, type Db } from './connection.ts';
import { runMigrations } from './migrate.ts';
import { seedIfNew, STARTER_SET } from './seed.ts';

/** Opens the database, brings its schema up to date and seeds it if it is new. */
export function setUpDatabase(file: string, starter = STARTER_SET): Db {
	const db = openDatabase(file);
	try {
		runMigrations(db, path.resolve('drizzle'));
		seedIfNew(db, starter);
		return db;
	} catch (error) {
		db.$client.close();
		throw error;
	}
}

/**
 * Opens a database that must already exist, and leaves its schema alone. For scripts that shouldn't
 * create a database in the wrong folder or apply migrations. Refuses one that still needs some.
 */
export function openExistingDatabase(file: string, migrationsFolder = path.resolve('drizzle')): Db {
	if (!existsSync(file)) throw new Error(`There is no database at ${file}.`);
	const journal = JSON.parse(
		readFileSync(path.join(migrationsFolder, 'meta', '_journal.json'), 'utf8')
	) as { entries: unknown[] };
	const db = openDatabase(file);
	try {
		const applied = db.$client.prepare('select count(*) from __drizzle_migrations').pluck().get();
		if ((applied as number) < journal.entries.length) {
			throw new Error(
				`${file} is from an earlier version of the app. Start the app with it once, then try again.`
			);
		}
		return db;
	} catch (error) {
		db.$client.close();
		throw error;
	}
}
