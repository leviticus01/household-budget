import { beforeEach, describe, expect, it } from 'vitest';
import { sessions } from '../db/schema.ts';
import { LoginLimit } from './login-limit.ts';
import { renewSession } from './sessions.ts';
import { signIn } from './sign-in.ts';
import { useTestDatabase } from '../test-db.ts';
import { createUser } from './users.ts';

const context = useTestDatabase();
const secret = 'a-secret-used-only-in-tests';
const NOW = new Date('2027-01-01T12:00:00Z');
const BLOCK_END = new Date('2027-01-01T12:15:00Z');
const right = { username: 'sam', password: 'correct horse', address: '192.168.1.20' };
const wrong = { ...right, password: 'wrong horse' };

let limit: LoginLimit;
const attempt = (values: typeof right) =>
	signIn({ db: context.db, limit, secret }, values, () => NOW);

beforeEach(async () => {
	limit = new LoginLimit();
	await createUser(context.db, { ...right, displayName: 'Sam' });
});

describe('signIn', () => {
	it('starts a session for the right password, ignoring username case', async () => {
		const result = await attempt({ ...right, username: 'Sam' });
		if (!result.ok) throw new Error('Expected to be signed in');
		expect(renewSession(context.db, secret, result.session.token, NOW)?.user.username).toBe('sam');
	});

	it('gives the same answer for a wrong password and an unknown username', async () => {
		const refused = { ok: false, blockedUntil: null };
		expect(await attempt(wrong)).toEqual(refused);
		expect(await attempt({ ...right, username: 'nobody' })).toEqual(refused);
		expect(await attempt({ ...right, username: '' })).toEqual(refused);
		expect(context.db.select().from(sessions).all()).toEqual([]);
	});

	it('refuses even the right password after 5 failures', async () => {
		for (let i = 0; i < 4; i++) await attempt(wrong);
		expect(await attempt(wrong)).toEqual({ ok: false, blockedUntil: BLOCK_END });
		expect(await attempt(right)).toEqual({ ok: false, blockedUntil: BLOCK_END });
	});

	it('limits unknown usernames too, so a block does not reveal who exists', async () => {
		for (let i = 0; i < 5; i++) await attempt({ ...wrong, username: 'nobody' });
		expect(await attempt({ ...wrong, username: 'nobody' })).toMatchObject({
			blockedUntil: BLOCK_END
		});
	});

	it('checks at most 5 of many guesses sent at once', async () => {
		const guesses = [...Array.from({ length: 5 }, () => wrong), right];
		const results = await Promise.all(guesses.map(attempt));
		expect(results.every((result) => !result.ok)).toBe(true);
	});
});
