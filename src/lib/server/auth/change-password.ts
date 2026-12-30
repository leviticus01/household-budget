import { and, eq, ne } from 'drizzle-orm';
import type { Db } from '../db/connection.ts';
import { sessions, users } from '../db/schema.ts';
import type { LoginLimit } from './login-limit.ts';
import { hashPassword, passwordProblem, verifyPassword } from './passwords.ts';
import { hashToken } from './sessions.ts';
import { findUser } from './users.ts';

export interface PasswordChange {
	userId: number;
	/** The session making the change, which stays signed in. */
	token: string;
	currentPassword: string;
	newPassword: string;
	repeatedPassword: string;
	address: string;
}

export type PasswordErrors = Partial<
	Record<'currentPassword' | 'newPassword' | 'repeatedPassword', string>
>;

export type ChangePasswordResult =
	{ ok: true } | { ok: false; errors: PasswordErrors; blockedUntil?: Date };

/**
 * Changes a password and signs out that person's other sessions. Wrong current passwords are
 * limited as failed sign-ins are, so a device left signed in can't be used to guess it.
 */
export async function changePassword(
	{ db, limit, secret }: { db: Db; limit: LoginLimit; secret: string },
	change: PasswordChange,
	now = () => new Date()
): Promise<ChangePasswordResult> {
	const { userId, token, currentPassword, newPassword, repeatedPassword, address } = change;
	const errors: PasswordErrors = {};
	if (!currentPassword) errors.currentPassword = 'Enter your current password.';
	const problem = passwordProblem(newPassword);
	if (problem) errors.newPassword = problem;
	else if (newPassword !== repeatedPassword) {
		errors.repeatedPassword = "The new passwords don't match.";
	}
	if (Object.keys(errors).length > 0) return { ok: false, errors };

	const key = String(userId);
	const blockedUntil = limit.start(key, address, now());
	if (blockedUntil) return { ok: false, errors: {}, blockedUntil };
	const user = db.select().from(users).where(eq(users.id, userId)).get();
	if (!user || !(await verifyPassword(user.passwordHash, currentPassword))) {
		return { ok: false, errors: { currentPassword: 'That is not your current password.' } };
	}
	limit.succeeded(key, address);

	const passwordHash = await hashPassword(newPassword);
	db.transaction((tx) => {
		tx.update(users).set({ passwordHash }).where(eq(users.id, userId)).run();
		tx.delete(sessions)
			.where(and(eq(sessions.userId, userId), ne(sessions.tokenHash, hashToken(secret, token))))
			.run();
	});
	return { ok: true };
}

/**
 * Sets a new password without the old one, and signs that person out everywhere. Only for the
 * terminal: whoever can run it can already open the database. Returns their display name, or null if
 * there is no such user.
 */
export async function resetPassword(
	db: Db,
	username: string,
	newPassword: string
): Promise<string | null> {
	const problem = passwordProblem(newPassword);
	if (problem) throw new Error(problem);
	const passwordHash = await hashPassword(newPassword);
	return db.transaction(
		(tx) => {
			const user = findUser(db, username);
			if (!user) return null;
			tx.update(users).set({ passwordHash }).where(eq(users.id, user.id)).run();
			tx.delete(sessions).where(eq(sessions.userId, user.id)).run();
			return user.displayName;
		},
		{ behavior: 'immediate' }
	);
}
