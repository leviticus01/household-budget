import { fail, redirect } from '@sveltejs/kit';
import { TZ } from '$app/env/private';
import { parseDate, parseYear, todayIn, yearProgress, yearsBeside } from '#lib/domain/dates.ts';
import { db } from '#lib/server/db/index.ts';
import { textField } from '#lib/server/form-data.ts';
import { getExpectedYear } from '#lib/server/services/expected.ts';
import { listYearsInUse } from '#lib/server/services/month.ts';
import {
	listOpenYearSections,
	listYearSections,
	orderYearSections
} from '#lib/server/services/page-sections.ts';
import { getPreferences } from '#lib/server/services/preferences.ts';
import { getYearSummary } from '#lib/server/services/year.ts';
import { overviewFor } from '#lib/server/wide.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ url, locals, cookies }) => {
	if (!locals.user) redirect(303, '/login');
	overviewFor(url, cookies);
	const today = todayIn(TZ);
	const current = parseDate(today).year;
	const year = parseYear(url.searchParams.get('year') ?? '') ?? current;
	const years = new Set([...listYearsInUse(db), current, year]);

	return {
		year,
		isCurrent: year === current,
		/** How much of the year has passed, in the current one. */
		progress: year === current ? yearProgress(today) : null,
		picker: { ...yearsBeside(year), years: [...years].sort((a, b) => a - b) },
		summary: getYearSummary(db, year, today, locals.user.id),
		/** The same year with everything still expected, for someone who has that switched on. */
		expected: getPreferences(db, locals.user.id).showExpected
			? getExpectedYear(db, year, today, locals.user.id)
			: null,
		sections: listYearSections(db, locals.user.id),
		/** The cards that start open. */
		openSections: listOpenYearSections(db, locals.user.id),
		/** Whether the cards are being put in a different order. */
		isArranging: url.searchParams.has('arrange') && getPreferences(db, locals.user.id).showRearrange
	};
};

export const actions = {
	orderSections: async ({ request, locals }) => {
		if (!locals.user) redirect(303, '/login');
		const wanted = textField(await request.formData(), 'order').split(' ');
		return orderYearSections(db, locals.user.id, wanted) ? {} : fail(400, {});
	}
} satisfies Actions;
