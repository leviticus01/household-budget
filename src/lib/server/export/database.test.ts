import Database from 'better-sqlite3';
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetPassword } from '../auth/change-password.ts';
import { verifyPassword } from '../auth/passwords.ts';
import { createSession } from '../auth/sessions.ts';
import { createUser, findUser } from '../auth/users.ts';
import type { Db } from '../db/connection.ts';
import { accounts, sessions, users } from '../db/schema.ts';
import { setUpDatabase } from '../db/setup.ts';
import { exportDatabase } from './database.ts';

const PASSWORD = 'correct horse';
let folder: string;
let file: string;
let db: Db;

beforeEach(async () => {
	folder = mkdtempSync(path.join(tmpdir(), 'budget-export-test-'));
	// Where the export makes its own copy, to check that none is left
	vi.stubEnv('TMPDIR', folder);
	file = path.join(folder, 'budget.db');
	db = setUpDatabase(file);
	const id = await createUser(db, { username: 'sam', displayName: 'Sam', password: PASSWORD });
	createSession(db, 'a-secret-used-only-in-tests', id, new Date());
});

afterEach(() => {
	vi.unstubAllEnvs();
	db.$client.close();
	rmSync(folder, { recursive: true, force: true });
});

describe('exportDatabase', () => {
	it('holds what was just saved, and leaves no copy behind', async () => {
		db.insert(accounts).values({ name: 'Just added', type: 'checking' }).run();
		const before = readdirSync(folder);
		const copy = new Database(await exportDatabase(file));
		expect(copy.prepare('select name from accounts').pluck().all()).toContain('Just added');
		copy.close();
		expect(readdirSync(folder)).toEqual(before);
	});

	it('holds no password hash or session, not even in its unused parts', async () => {
		const { passwordHash } = db.select().from(users).get()!;
		const { tokenHash } = db.select().from(sessions).get()!;
		const copy = await exportDatabase(file);
		expect(copy.includes('Sam')).toBe(true);
		expect(copy.includes(passwordHash)).toBe(false);
		expect(copy.includes(tokenHash)).toBe(false);
		// The real one is untouched
		expect(db.select().from(users).get()!.passwordHash).toBe(passwordHash);
		expect(db.select().from(sessions).all()).toHaveLength(1);
	});

	it('can be restored, and signed in to after setting a new password', async () => {
		db.delete(accounts).run();
		const target = path.join(folder, 'restored.db');
		writeFileSync(target, await exportDatabase(file));
		const restored = setUpDatabase(target);
		// Not seeded again
		expect(restored.select().from(accounts).all()).toEqual([]);
		const hash = () => findUser(restored, 'sam')!.passwordHash;
		expect(await verifyPassword(hash(), PASSWORD)).toBe(false);
		expect(await resetPassword(restored, 'sam', 'battery staple')).toBe('Sam');
		expect(await verifyPassword(hash(), 'battery staple')).toBe(true);
		restored.$client.close();
	});
});
