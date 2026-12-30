import { and, eq, isNull, lte } from 'drizzle-orm';
import { createHmac, randomBytes } from 'node:crypto';
import type { Db } from '../db/connection.ts';
import { sessions, users } from '../db/schema.ts';

export const SESSION_LIFETIME_MS = 90 * 24 * 60 * 60 * 1000;

export interface SessionUser {
	id: number;
	username: string;
	displayName: string;
}

/** What the browser's cookie needs. The token itself is never stored in the database. */
export interface SessionCookie {
	token: string;
	expiresAt: Date;
}

/** Without the secret, a copy of the database can't be used to recognize or forge tokens. */
export function hashToken(secret: string, token: string): string {
	return createHmac('sha256', secret).update(token).digest('hex');
}

const expiryFrom = (now: Date) => new Date(now.getTime() + SESSION_LIFETIME_MS);

/** Starts a session, and clears out any that have expired. */
export function createSession(db: Db, secret: string, userId: number, now: Date): SessionCookie {
	db.delete(sessions).where(lte(sessions.expiresAt, now)).run();

	const token = randomBytes(32).toString('base64url');
	const expiresAt = expiryFrom(now);
	db.insert(sessions)
		.values({ tokenHash: hashToken(secret, token), userId, createdAt: now, expiresAt })
		.run();
	return { token, expiresAt };
}

/**
 * Finds who a token belongs to and gives the session another 90 days.
 * Returns null, and deletes the session, if it has expired. Someone deleted while signing in can
 * still be given a session, so theirs are refused too.
 */
export function renewSession(
	db: Db,
	secret: string,
	token: string,
	now: Date
): { user: SessionUser; expiresAt: Date } | null {
	const tokenHash = hashToken(secret, token);
	const found = db
		.select({
			user: { id: users.id, username: users.username, displayName: users.displayName },
			expiresAt: sessions.expiresAt
		})
		.from(sessions)
		.innerJoin(users, and(eq(users.id, sessions.userId), isNull(users.deletedAt)))
		.where(eq(sessions.tokenHash, tokenHash))
		.get();
	if (!found) return null;

	if (found.expiresAt <= now) {
		db.delete(sessions).where(eq(sessions.tokenHash, tokenHash)).run();
		return null;
	}

	const expiresAt = expiryFrom(now);
	db.update(sessions).set({ expiresAt }).where(eq(sessions.tokenHash, tokenHash)).run();
	return { user: found.user, expiresAt };
}

export function deleteSession(db: Db, secret: string, token: string): void {
	db.delete(sessions)
		.where(eq(sessions.tokenHash, hashToken(secret, token)))
		.run();
}
