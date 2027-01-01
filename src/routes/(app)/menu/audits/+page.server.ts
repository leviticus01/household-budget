import { fail, redirect } from '@sveltejs/kit';
import { formatDay, formatMonth, parseDate } from '#lib/domain/dates.ts';
import { db } from '#lib/server/db/index.ts';
import { readId, textField } from '#lib/server/form-data.ts';
import { deleteAudit, listAudits } from '#lib/server/services/audits.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ url, locals }) => {
	if (!locals.user) redirect(303, '/login');
	return {
		audits: listAudits(db).map((audit) => ({
			...audit,
			day: formatDay(audit.date),
			monthName: formatMonth(parseDate(audit.date))
		})),
		openId: readId(url.searchParams.get('open'))
	};
};

export const actions = {
	delete: async ({ request }) => {
		const id = readId(textField(await request.formData(), 'id'));
		const date = id && deleteAudit(db, id);
		if (!date) return fail(404, { problem: 'That audit has already been deleted.' });
		return { message: `Deleted the audit from ${formatDay(date)}.` };
	}
} satisfies Actions;
