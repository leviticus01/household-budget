import { describe, expect, it } from 'vitest';
import { readOrigin, readSessionSecret, readTimeZone } from './settings.ts';

describe('readOrigin', () => {
	it.each([
		['https://budget.example.com', 'https://budget.example.com'],
		['HTTPS://Budget.example.com/', 'https://budget.example.com'],
		['http://localhost:3080', 'http://localhost:3080']
	])('accepts %s', (value, origin) => {
		expect(readOrigin(value)).toBe(origin);
	});

	it.each([
		undefined,
		'',
		'budget.example.com',
		'ftp://localhost',
		'http://budget.example.com',
		'http://192.168.1.10:3080',
		'http://localhost.example.com'
	])('refuses %s', (value) => {
		expect(() => readOrigin(value)).toThrow('ORIGIN must be');
	});
});

describe('readSessionSecret', () => {
	it('accepts a long random string', () => {
		expect(readSessionSecret('0123456789abcdef'.repeat(4))).toBe('0123456789abcdef'.repeat(4));
	});

	it.each([undefined, '', 'short', 'replace-with-a-long-random-string'])('refuses %s', (value) => {
		expect(() => readSessionSecret(value)).toThrow('SESSION_SECRET must be');
	});
});

describe('readTimeZone', () => {
	it('uses Chicago unless another zone is set', () => {
		expect(readTimeZone(undefined)).toBe('America/Chicago');
		expect(readTimeZone('')).toBe('America/Chicago');
		expect(readTimeZone('Europe/Paris')).toBe('Europe/Paris');
	});

	it('refuses a zone that does not exist', () => {
		expect(() => readTimeZone('America/Chicagoo')).toThrow('TZ must be');
	});
});
