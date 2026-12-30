import { fail, redirect } from '@sveltejs/kit';
import { SESSION_SECRET } from '$app/env/private';
import { readSessionCookie, setSessionCookie } from '#lib/server/auth/cookie.ts';
import { LoginLimit } from '#lib/server/auth/login-limit.ts';
import { deleteSession } from '#lib/server/auth/sessions.ts';
import { signIn } from '#lib/server/auth/sign-in.ts';
import { db } from '#lib/server/db/index.ts';
import { textField } from '#lib/server/form-data.ts';
import type { Actions, PageServerLoad } from './$types';

// The form needs no JavaScript. Without it, nothing can clear what someone types while the page loads.
export const csr = false;

const limit = new LoginLimit();

export const load: PageServerLoad = ({ locals }) => {
	if (locals.user) redirect(303, '/');
};

export const actions = {
	default: async ({ request, cookies, getClientAddress }) => {
		const form = await request.formData();
		const username = textField(form, 'username');
		const password = textField(form, 'password');
		if (!username.trim() || !password) {
			return fail(400, { username, message: 'Enter your username and password.' });
		}

		const result = await signIn(
			{ db, limit, secret: SESSION_SECRET },
			// The address of the connection itself, unless ADDRESS_HEADER is set
			{ username, password, address: getClientAddress() }
		);
		if (!result.ok) {
			if (!result.blockedUntil) {
				return fail(400, { username, message: 'Wrong username or password.' });
			}
			const minutes = Math.max(1, Math.ceil((result.blockedUntil.getTime() - Date.now()) / 60_000));
			const wait = minutes === 1 ? '1 minute' : `${minutes} minutes`;
			return fail(429, {
				username,
				message: `Too many failed sign-ins. Try again in ${wait}.`
			});
		}

		// Signing in again on the same device replaces its old session
		const oldToken = readSessionCookie(cookies);
		if (oldToken) deleteSession(db, SESSION_SECRET, oldToken);
		setSessionCookie(cookies, result.session);
		redirect(303, '/');
	}
} satisfies Actions;
