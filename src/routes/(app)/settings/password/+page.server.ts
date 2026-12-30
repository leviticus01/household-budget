import { fail, redirect } from '@sveltejs/kit';
import { SESSION_SECRET } from '$app/env/private';
import { changePassword } from '#lib/server/auth/change-password.ts';
import { readSessionCookie } from '#lib/server/auth/cookie.ts';
import { LoginLimit } from '#lib/server/auth/login-limit.ts';
import { db } from '#lib/server/db/index.ts';
import { textField } from '#lib/server/form-data.ts';
import type { Actions, PageServerLoad } from './$types';

const limit = new LoginLimit();

export const load: PageServerLoad = ({ locals }) => {
	if (!locals.user) redirect(303, '/login');
	return { username: locals.user.username };
};

export const actions = {
	default: async ({ request, locals, cookies, getClientAddress }) => {
		const token = readSessionCookie(cookies);
		if (!locals.user || !token) redirect(303, '/login');
		const form = await request.formData();
		const result = await changePassword(
			{ db, limit, secret: SESSION_SECRET },
			{
				userId: locals.user.id,
				token,
				currentPassword: textField(form, 'currentPassword'),
				newPassword: textField(form, 'newPassword'),
				repeatedPassword: textField(form, 'repeatedPassword'),
				address: getClientAddress()
			}
		);
		// Typed passwords are never sent back
		if (result.ok) {
			return { message: 'Password changed. Your other devices have been signed out.' };
		}
		if (result.blockedUntil) {
			return fail(429, {
				problem: 'Too many wrong passwords. Try again in 15 minutes.',
				errors: result.errors
			});
		}
		return fail(400, { errors: result.errors });
	}
} satisfies Actions;
