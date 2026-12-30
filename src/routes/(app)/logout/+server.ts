import { redirect } from '@sveltejs/kit';
import { SESSION_SECRET } from '$app/env/private';
import { clearSessionCookie, readSessionCookie } from '#lib/server/auth/cookie.ts';
import { deleteSession } from '#lib/server/auth/sessions.ts';
import { db } from '#lib/server/db/index.ts';
import type { RequestHandler } from './$types';

// Only POST, so that a link or preloaded page can't sign anyone out
export const POST: RequestHandler = ({ cookies }) => {
	const token = readSessionCookie(cookies);
	if (token) deleteSession(db, SESSION_SECRET, token);
	clearSessionCookie(cookies);
	redirect(303, '/login');
};
