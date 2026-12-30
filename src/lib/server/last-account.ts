import type { Cookies } from '@sveltejs/kit';
import { ORIGIN } from '$app/env/private';
import { readId } from './form-data.ts';

// A cookie keeps this separate for each device, and lets the server fill in the form before any
// JavaScript runs.
const NAME = 'last_account';
const YEAR_IN_SECONDS = 365 * 24 * 60 * 60;

export function readLastAccount(cookies: Cookies): number | null {
	return readId(cookies.get(NAME) ?? null);
}

export function rememberLastAccount(cookies: Cookies, accountId: number): void {
	cookies.set(NAME, String(accountId), {
		path: '/',
		httpOnly: true,
		sameSite: 'lax',
		secure: ORIGIN.startsWith('https:'),
		maxAge: YEAR_IN_SECONDS
	});
}
