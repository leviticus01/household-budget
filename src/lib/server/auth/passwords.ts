import { hash, verify } from '@node-rs/argon2';

export const MIN_PASSWORD_LENGTH = 8;

/** Returns what is wrong with a new password, or null if it is acceptable. */
export function passwordProblem(password: string): string | null {
	return [...password].length < MIN_PASSWORD_LENGTH
		? `The password needs at least ${MIN_PASSWORD_LENGTH} characters.`
		: null;
}

// Devices can encode the same accented letter differently, so both sides use one form.
const normalize = (password: string) => password.normalize('NFC');

/** Hashes with the library's defaults: argon2id, 19 MiB of memory, 2 passes, random salt. */
export function hashPassword(password: string): Promise<string> {
	return hash(normalize(password));
}

export function verifyPassword(passwordHash: string, password: string): Promise<boolean> {
	return verify(passwordHash, normalize(password));
}
