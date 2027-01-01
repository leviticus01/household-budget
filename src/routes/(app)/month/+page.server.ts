import { fail, redirect } from '@sveltejs/kit';
import { TZ } from '$app/env/private';
import {
	addMonths,
	compareMonths,
	formatMonth,
	monthText,
	parseDate,
	parseMonth,
	todayIn
} from '#lib/domain/dates.ts';
import { db } from '#lib/server/db/index.ts';
import { textField } from '#lib/server/form-data.ts';
import { monthActions } from '#lib/server/month-actions.ts';
import { linkTo, monthOptions } from '#lib/server/month-options.ts';
import { listAccountMonths } from '#lib/server/services/accounts.ts';
import { getExpectedMonth } from '#lib/server/services/expected.ts';
import { getMonthSummary, listYearsInUse } from '#lib/server/services/month.ts';
import {
	listOpenSections,
	listPageSections,
	orderPageSections
} from '#lib/server/services/page-sections.ts';
import { getPreferences } from '#lib/server/services/preferences.ts';
import { getMonthStart } from '#lib/server/services/running-total.ts';
import { overviewFor } from '#lib/server/wide.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ url, locals, cookies }) => {
	if (!locals.user) redirect(303, '/login');
	overviewFor(url, cookies);
	const today = todayIn(TZ);
	const current = parseDate(today);
	const period = parseMonth(url.searchParams.get('month') ?? '') ?? current;
	const years = new Set([...listYearsInUse(db), current.year, period.year]);

	return {
		month: monthText(period),
		monthName: formatMonth(period),
		isCurrent: compareMonths(period, current) === 0,
		isFuture: compareMonths(period, current) > 0,
		picker: {
			previous: linkTo(addMonths(period, -1)),
			next: linkTo(addMonths(period, 1)),
			years: monthOptions(years)
		},
		summary: getMonthSummary(db, period, today, locals.user.id),
		/** The same month with everything still expected, for someone who has that switched on. */
		expected: getPreferences(db, locals.user.id).showExpected
			? getExpectedMonth(db, period, today, locals.user.id)
			: null,
		accounts: listAccountMonths(db, period),
		sections: listPageSections(db, locals.user.id),
		/** The cards that start open. */
		openSections: listOpenSections(db, locals.user.id),
		/** Whether cards and categories are being put in a different order. */
		isArranging:
			url.searchParams.has('arrange') && getPreferences(db, locals.user.id).showRearrange,
		start: getMonthStart(db, period),
		/** Whether the running total's starting balance is being entered. */
		isEditingStart: url.searchParams.has('start')
	};
};

export const actions = {
	...monthActions,
	orderSections: async ({ request, locals }) => {
		if (!locals.user) redirect(303, '/login');
		const wanted = textField(await request.formData(), 'order').split(' ');
		return orderPageSections(db, locals.user.id, wanted) ? {} : fail(400, {});
	}
} satisfies Actions;
