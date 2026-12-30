import type { Db } from '../db/connection.ts';
import type { LoginLimit } from './login-limit.ts';
import { hashPassword, verifyPassword } from './passwords.ts';
import { createSession, type SessionCookie } from './sessions.ts';
import { findUser, normalizeUsername, usernameProblem } from './users.ts';

export interface SignInAttempt {
	username: string;
	password: string;
	address: string;
}

export type SignInResult =
	{ ok: true; session: SessionCookie } | { ok: false; blockedUntil: Date | null };

// Checked when the username doesn't exist, so the response time doesn't reveal which ones do.
let decoyHash: Promise<string> | undefined;

export async function signIn(
	{ db, limit, secret }: { db: Db; limit: LoginLimit; secret: string },
	attempt: SignInAttempt,
	now = () => new Date()
): Promise<SignInResult> {
	const username = normalizeUsername(attempt.username);
	// No such user can exist, and unlimited text shouldn't be kept in the limiter's memory
	if (usernameProblem(username)) return { ok: false, blockedUntil: null };

	const blockedUntil = limit.start(username, attempt.address, now());
	if (blockedUntil) return { ok: false, blockedUntil };

	const user = findUser(db, username);
	decoyHash ??= hashPassword('no user has this password');
	const matches = await verifyPassword(user?.passwordHash ?? (await decoyHash), attempt.password);
	if (!user || !matches) {
		return { ok: false, blockedUntil: limit.blockedUntil(username, attempt.address, now()) };
	}

	limit.succeeded(username, attempt.address);
	return { ok: true, session: createSession(db, secret, user.id, now()) };
}
