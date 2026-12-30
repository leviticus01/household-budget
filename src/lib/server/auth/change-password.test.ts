import { beforeEach, describe, expect, it } from 'vitest';
import { useTestDatabase } from '../test-db.ts';
import { changePassword, resetPassword, type PasswordChange } from './change-password.ts';
import { LoginLimit } from './login-limit.ts';
import { verifyPassword } from './passwords.ts';
import { createSession, renewSession } from './sessions.ts';
import { createUser, findUser } from './users.ts';

const context = useTestDatabase();
const secret = 'a-secret-used-only-in-tests';
const NOW = new Date('2027-01-01T12:00:00Z');
const OLD = 'correct horse';
const NEW = 'battery staple';

let limit: LoginLimit;
let sam: number;
let here: string;
let elsewhere: string;
let alexToken: string;

beforeEach(async () => {
	limit = new LoginLimit();
	sam = await createUser(context.db, { username: 'sam', displayName: 'Sam', password: OLD });
	const alex = await createUser(context.db, {
		username: 'alex',
		displayName: 'Alex',
		password: OLD
	});
	const start = (userId: number) => createSession(context.db, secret, userId, NOW).token;
	[here, elsewhere, alexToken] = [start(sam), start(sam), start(alex)];
});

const change = (changes: Partial<PasswordChange> = {}) =>
	changePassword(
		{ db: context.db, limit, secret },
		{
			userId: sam,
			token: here,
			currentPassword: OLD,
			newPassword: NEW,
			repeatedPassword: NEW,
			address: '192.168.1.20',
			...changes
		},
		() => NOW
	);
const isSignedIn = (token: string) => renewSession(context.db, secret, token, NOW) !== null;
const matches = (password: string) =>
	verifyPassword(findUser(context.db, 'sam')!.passwordHash, password);

it("changes the password and signs out only that person's other sessions", async () => {
	expect(await change()).toEqual({ ok: true });
	expect(await matches(NEW)).toBe(true);
	expect(await matches(OLD)).toBe(false);
	expect(isSignedIn(here)).toBe(true);
	expect(isSignedIn(elsewhere)).toBe(false);
	expect(isSignedIn(alexToken)).toBe(true);
	expect(await verifyPassword(findUser(context.db, 'alex')!.passwordHash, OLD)).toBe(true);
});

it.each([
	[{ currentPassword: 'wrong horse' }, 'currentPassword'],
	[{ currentPassword: '' }, 'currentPassword'],
	[{ newPassword: 'short', repeatedPassword: 'short' }, 'newPassword'],
	[{ repeatedPassword: 'battery stapler' }, 'repeatedPassword']
])('refuses %j and changes nothing', async (changes, field) => {
	const result = await change(changes);
	expect(result.ok).toBe(false);
	expect(result).toHaveProperty(['errors', field]);
	expect(await matches(OLD)).toBe(true);
	expect(isSignedIn(elsewhere)).toBe(true);
});

it('stops guesses at the current password after 5 failures', async () => {
	for (let i = 0; i < 5; i++) await change({ currentPassword: `guess ${i}` });
	expect(await change()).toMatchObject({
		ok: false,
		blockedUntil: new Date('2027-01-01T12:15:00Z')
	});
	expect(await matches(OLD)).toBe(true);
});

it('does not count mistakes in the new password as guesses', async () => {
	for (let i = 0; i < 6; i++) await change({ repeatedPassword: 'different' });
	expect(await change()).toEqual({ ok: true });
});

describe('resetPassword', () => {
	it('needs no old password, and signs out only that person, everywhere', async () => {
		expect(await resetPassword(context.db, ' SAM ', NEW)).toBe('Sam');
		expect(await matches(NEW)).toBe(true);
		expect(await matches(OLD)).toBe(false);
		expect([here, elsewhere, alexToken].map(isSignedIn)).toEqual([false, false, true]);
		expect(await verifyPassword(findUser(context.db, 'alex')!.passwordHash, OLD)).toBe(true);
	});

	it('refuses a short password or an unknown username', async () => {
		await expect(resetPassword(context.db, 'sam', 'short')).rejects.toThrow('at least 8');
		expect(await resetPassword(context.db, 'kim', NEW)).toBeNull();
		expect(await matches(OLD)).toBe(true);
		expect(isSignedIn(here)).toBe(true);
	});
});
