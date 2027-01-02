import { redirect } from '@sveltejs/kit';
import { DATA_DIR, TZ } from '$app/env/private';
import { todayIn } from '#lib/domain/dates.ts';
import { confirmLimit, confirmPassword } from '#lib/server/auth/confirm-password.ts';
import { db } from '#lib/server/db/index.ts';
import { exportDatabase } from '#lib/server/export/database.ts';
import { textField } from '#lib/server/form-data.ts';
import { databaseFile } from '#lib/server/settings.ts';
import type { RequestHandler } from './$types';

/** Downloads a copy of the database, for someone who enters their password again. */
export const POST: RequestHandler = async ({ request, locals, getClientAddress }) => {
	if (!locals.user) redirect(303, '/login');
	const confirmed = await confirmPassword(
		{ db, limit: confirmLimit },
		{
			userId: locals.user.id,
			password: textField(await request.formData(), 'password'),
			address: getClientAddress()
		},
		new Date()
	);
	if (!confirmed.ok) {
		redirect(303, `/menu/export?problem=${confirmed.blockedUntil ? 'blocked' : 'password'}`);
	}
	const copy = await exportDatabase(databaseFile(DATA_DIR)).catch((error: unknown) => {
		console.error('The database export failed:', error);
		return null;
	});
	if (!copy) redirect(303, '/menu/export?problem=failed');
	return new Response(copy, {
		headers: {
			'content-type': 'application/octet-stream',
			'content-length': String(copy.length),
			// Not named like a backup, which has everyone's passwords and can be restored by itself
			'content-disposition': `attachment; filename="household-budget-${todayIn(TZ)}.db"`
		}
	});
};
