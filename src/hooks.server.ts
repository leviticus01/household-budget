import { redirect } from '@sveltejs/kit';
import type { Handle } from '@sveltejs/kit/hooks';
import { SESSION_SECRET } from '$app/env/private';
import { DEFAULT_PREFERENCES } from '#lib/domain/preferences.ts';
import {
	clearSessionCookie,
	readSessionCookie,
	setSessionCookie
} from '#lib/server/auth/cookie.ts';
import { renewSession } from '#lib/server/auth/sessions.ts';
import { getPreferences } from '#lib/server/services/preferences.ts';
// Importing the database also migrates and seeds it before the first request
import { db } from '#lib/server/db/index.ts';

// Every other route needs a signed-in user, including ones that don't exist.
// Static assets are served before this hook runs.
const PUBLIC_ROUTES = new Set<string | null>(['/login', '/healthz']);

export const handle: Handle = async ({ event, resolve }) => {
	event.locals.user = null;

	const token = readSessionCookie(event.cookies);
	if (token) {
		const session = renewSession(db, SESSION_SECRET, token, new Date());
		if (session) {
			event.locals.user = session.user;
			setSessionCookie(event.cookies, { token, expiresAt: session.expiresAt });
		} else {
			clearSessionCookie(event.cookies);
		}
	}

	if (!event.locals.user && !PUBLIC_ROUTES.has(event.route.id)) redirect(303, '/login');

	// Set before the page is sent, so it never flashes in the other colors. The login page follows
	// the device, because nobody is signed in yet.
	const { theme } = event.locals.user
		? getPreferences(db, event.locals.user.id)
		: DEFAULT_PREFERENCES;
	const response = await resolve(event, {
		transformPageChunk: ({ html }) => html.replace('%theme%', theme)
	});
	// Keep budget pages out of the browser's cache, so they can't be reopened after signing out
	if (event.locals.user) response.headers.set('cache-control', 'no-store');
	return response;
};
