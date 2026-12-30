import { describe, expect, it } from 'vitest';
import { hashPassword, passwordProblem, verifyPassword } from './passwords.ts';

describe('passwordProblem', () => {
	it('requires 8 characters and nothing else', () => {
		expect(passwordProblem('1234567')).toContain('at least 8 characters');
		expect(passwordProblem('12345678')).toBeNull();
		expect(passwordProblem('        ')).toBeNull();
	});

	it('counts an emoji as one character', () => {
		expect(passwordProblem('🐟🐟🐟🐟')).not.toBeNull();
	});
});

describe('hashPassword and verifyPassword', () => {
	it('uses argon2id and does not contain the password', async () => {
		const hash = await hashPassword('correct horse');
		expect(hash).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
		expect(hash).not.toContain('correct horse');
	});

	it('salts, so the same password never hashes the same way twice', async () => {
		expect(await hashPassword('correct horse')).not.toBe(await hashPassword('correct horse'));
	});

	it('accepts only the exact password', async () => {
		const hash = await hashPassword('correct horse');
		expect(await verifyPassword(hash, 'correct horse')).toBe(true);
		expect(await verifyPassword(hash, 'Correct horse')).toBe(false);
		expect(await verifyPassword(hash, 'correct horse ')).toBe(false);
		expect(await verifyPassword(hash, '')).toBe(false);
	});

	it('treats both encodings of an accented letter as the same', async () => {
		const hash = await hashPassword('caf\u00e9 au lait');
		expect(await verifyPassword(hash, 'cafe\u0301 au lait')).toBe(true);
	});
});
