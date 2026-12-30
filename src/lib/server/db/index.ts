import { building } from '$app/env';
import { DATA_DIR } from '$app/env/private';
import { databaseFile } from '../settings.ts';
import type { Db } from './connection.ts';
import { setUpDatabase } from './setup.ts';

/**
 * The app's one database connection. Tests use `setUpDatabase` with a temporary file instead.
 * The build also loads this file, and must not touch data, so there is no connection then.
 */
export const db: Db = building
	? (undefined as unknown as Db)
	: setUpDatabase(databaseFile(DATA_DIR));

if (!building) process.once('sveltekit:shutdown', () => db.$client.close());
