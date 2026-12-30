import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach } from 'vitest';
import { TEST_HOUSEHOLD } from '../../../tests/household.ts';
import type { Db } from './db/connection.ts';
import { setUpDatabase } from './db/setup.ts';

/** Gives each test in the file a new temporary database, with the test household. Read `.db` inside a test. */
export function useTestDatabase(): { db: Db } {
	const context = {} as { db: Db };
	let folder: string;

	beforeEach(() => {
		folder = mkdtempSync(path.join(tmpdir(), 'budget-test-'));
		context.db = setUpDatabase(path.join(folder, 'budget.db'), TEST_HOUSEHOLD);
	});

	afterEach(() => {
		context.db.$client.close();
		rmSync(folder, { recursive: true, force: true });
	});

	return context;
}
