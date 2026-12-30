import { beforeEach, describe, expect, it } from 'vitest';
import { LoginLimit } from './login-limit.ts';

const at = (minutes: number) => new Date(Date.UTC(2027, 0, 1, 12) + minutes * 60_000);
const PHONE = '192.168.1.20';

describe('LoginLimit', () => {
	let limit: LoginLimit;
	beforeEach(() => {
		limit = new LoginLimit();
	});

	const attempt = (minute: number, username = 'sam', address = PHONE) =>
		limit.start(username, address, at(minute));

	it('allows 5 failures, then blocks until 15 minutes after the 5th', () => {
		for (const minute of [0, 1, 2, 3, 4]) expect(attempt(minute)).toBeNull();
		expect(limit.blockedUntil('sam', PHONE, at(4))).toEqual(at(19));
		expect(attempt(5)).toEqual(at(19));
		expect(attempt(18.99)).toEqual(at(19));
		expect(attempt(19)).toBeNull();
	});

	it('does not extend the block when attempts continue', () => {
		for (let i = 0; i < 5; i++) attempt(0);
		for (let minute = 1; minute < 15; minute++) expect(attempt(minute)).toEqual(at(15));
		expect(attempt(15)).toBeNull();
	});

	it('gives 5 new tries once a block ends', () => {
		for (let i = 0; i < 5; i++) attempt(0);
		for (let i = 0; i < 5; i++) expect(attempt(15)).toBeNull();
		expect(attempt(15)).toEqual(at(30));
	});

	it('only counts failures from the last 15 minutes', () => {
		for (const minute of [0, 1, 2, 3]) attempt(minute);
		expect(attempt(15)).toBeNull(); // the one at minute 0 no longer counts
		expect(limit.blockedUntil('sam', PHONE, at(15))).toBeNull();
		expect(attempt(15.5)).toBeNull();
		expect(attempt(15.6)).toEqual(at(30.5));
	});

	it('starts over after a successful sign-in, even on the 5th try', () => {
		for (let i = 0; i < 5; i++) attempt(0);
		limit.succeeded('sam', PHONE);
		for (let i = 0; i < 5; i++) expect(attempt(1)).toBeNull();
		expect(attempt(1)).not.toBeNull();
	});

	it('counts each username and address pair separately', () => {
		for (let i = 0; i < 5; i++) attempt(0);
		expect(attempt(1)).not.toBeNull();
		expect(attempt(1, 'alex')).toBeNull();
		expect(attempt(1, 'sam', '192.168.1.21')).toBeNull();
	});
});
