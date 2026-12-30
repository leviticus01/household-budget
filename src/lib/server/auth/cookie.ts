import type { Cookies } from '@sveltejs/kit';
import { dev } from '$app/env';
import { ORIGIN } from '$app/env/private';
import type { SessionCookie } from './sessions.ts';

// Cookies ignore the port, so with one name, development and the real app would sign each other out
const NAME = dev ? 'session-dev' : 'session';
const OPTIONS = {
	path: '/',
	httpOnly: true,
	sameSite: 'lax',
	secure: ORIGIN.startsWith('https:')
} as const;

export function readSessionCookie(cookies: Cookies): string | undefined {
	return cookies.get(NAME);
}

export function setSessionCookie(cookies: Cookies, { token, expiresAt }: SessionCookie): void {
	cookies.set(NAME, token, { ...OPTIONS, expires: expiresAt });
}

export function clearSessionCookie(cookies: Cookies): void {
	cookies.delete(NAME, OPTIONS);
}
