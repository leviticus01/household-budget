import { describe, expect, it } from 'vitest';
import { sessions, users } from '../db/schema.ts';
import { createSession, deleteSession, renewSession, SESSION_LIFETIME_MS } from './sessions.ts';
import { useTestDatabase } from '../test-db.ts';

const context = useTestDatabase();
const SECRET = 'a-secret-used-only-in-tests';
const START = new Date('2027-01-01T12:00:00Z');
const DAY = 24 * 60 * 60 * 1000;
const after = (ms: number) => new Date(START.getTime() + ms);

function addUser(username = 'sam'): number {
	return context.db
		.insert(users)
		.values({ username, displayName: 'Sam', passwordHash: 'x' })
		.returning({ id: users.id })
		.get().id;
}

const stored = () => context.db.select().from(sessions).all();

describe('sessions', () => {
	it('last 90 days', () => {
		const { expiresAt } = createSession(context.db, SECRET, addUser(), START);
		expect(expiresAt).toEqual(after(90 * DAY));
		expect(stored()[0]).toMatchObject({ createdAt: START, expiresAt });
	});

	it('identify the user without exposing the password hash', () => {
		const id = addUser();
		const { token } = createSession(context.db, SECRET, id, START);
		expect(renewSession(context.db, SECRET, token, START)?.user).toEqual({
			id,
			username: 'sam',
			displayName: 'Sam'
		});
	});

	it('get a different random token each time, stored only as a keyed hash', () => {
		const id = addUser();
		const first = createSession(context.db, SECRET, id, START).token;
		const second = createSession(context.db, SECRET, id, START).token;
		expect(first).not.toBe(second);
		expect(Buffer.from(first, 'base64url')).toHaveLength(32);
		expect(JSON.stringify(stored())).not.toContain(first);
		expect(renewSession(context.db, 'another-secret', first, START)).toBeNull();
	});

	it('refuse unknown tokens, including a stored hash', () => {
		createSession(context.db, SECRET, addUser(), START);
		expect(renewSession(context.db, SECRET, '', START)).toBeNull();
		expect(renewSession(context.db, SECRET, stored()[0].tokenHash, START)).toBeNull();
	});

	it('work until the last moment, then expire and are deleted', () => {
		const id = addUser();
		const early = createSession(context.db, SECRET, id, START).token;
		expect(renewSession(context.db, SECRET, early, after(SESSION_LIFETIME_MS - 1))).not.toBeNull();

		deleteSession(context.db, SECRET, early);
		const late = createSession(context.db, SECRET, id, START).token;
		expect(renewSession(context.db, SECRET, late, after(SESSION_LIFETIME_MS))).toBeNull();
		expect(stored()).toEqual([]);
	});

	it('get another 90 days with every use', () => {
		const { token } = createSession(context.db, SECRET, addUser(), START);
		for (const day of [1, 80, 160, 249]) {
			const renewed = renewSession(context.db, SECRET, token, after(day * DAY));
			expect(renewed?.expiresAt).toEqual(after((day + 90) * DAY));
		}
		expect(stored()[0].createdAt).toEqual(START);
		expect(renewSession(context.db, SECRET, token, after((249 + 90) * DAY))).toBeNull();
	});

	it('end one at a time when signing out', () => {
		const id = addUser();
		const phone = createSession(context.db, SECRET, id, START).token;
		const laptop = createSession(context.db, SECRET, id, START).token;
		deleteSession(context.db, SECRET, phone);
		expect(renewSession(context.db, SECRET, phone, START)).toBeNull();
		expect(renewSession(context.db, SECRET, laptop, START)).not.toBeNull();
	});

	it('are cleared out after expiring, when someone next signs in', () => {
		createSession(context.db, SECRET, addUser('sam'), START);
		createSession(context.db, SECRET, addUser('alex'), after(90 * DAY));
		expect(stored()).toHaveLength(1);
	});
});
