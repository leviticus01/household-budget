import { eq } from 'drizzle-orm';
import type { Db } from '../db/connection.ts';
import { users } from '../db/schema.ts';
import { LoginLimit } from './login-limit.ts';
import { verifyPassword } from './passwords.ts';

/** Shared by every page that asks for the password again, so that each doesn't add more guesses. */
export const confirmLimit = new LoginLimit();

export type Confirmation = { ok: true } | { ok: false; blockedUntil: Date | null };

/**
 * Checks the password of someone already signed in. Wrong ones are limited as failed sign-ins are,
 * so a device left signed in can't be used to guess it.
 */
export async function confirmPassword(
	{ db, limit }: { db: Db; limit: LoginLimit },
	{ userId, password, address }: { userId: number; password: string; address: string },
	now: Date
): Promise<Confirmation> {
	const key = String(userId);
	const blockedUntil = limit.start(key, address, now);
	if (blockedUntil) return { ok: false, blockedUntil };
	const user = db.select().from(users).where(eq(users.id, userId)).get();
	if (!user || !(await verifyPassword(user.passwordHash, password))) {
		return { ok: false, blockedUntil: null };
	}
	limit.succeeded(key, address);
	return { ok: true };
}
