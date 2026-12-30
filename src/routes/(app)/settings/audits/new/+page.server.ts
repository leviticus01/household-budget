import { fail, redirect } from '@sveltejs/kit';
import { TZ } from '$app/env/private';
import { formatMonth, parseDate, todayIn } from '#lib/domain/dates.ts';
import { readAuditForm } from '#lib/server/audit-form.ts';
import { db } from '#lib/server/db/index.ts';
import { getAuditSources, saveAudit } from '#lib/server/services/audits.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => {
	if (!locals.user) redirect(303, '/login');
	const today = todayIn(TZ);
	return { ...getAuditSources(db, today), monthName: formatMonth(parseDate(today)) };
};

export const actions = {
	default: async ({ request, locals }) => {
		if (!locals.user) redirect(303, '/login');
		const { values, seen } = readAuditForm(await request.formData());
		const result = saveAudit(db, values, seen, todayIn(TZ), locals.user.id);
		if (result.ok) {
			redirect(303, `/settings/audits?open=${result.id}`);
		}
		if (result.reason === 'changed') {
			return fail(409, {
				values,
				errors: {},
				problem:
					'Not saved, because the figures have changed since they were shown. Check the comparison again, then save.'
			});
		}
		return fail(400, { values, errors: result.errors });
	}
} satisfies Actions;
