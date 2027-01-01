import { fail, redirect } from '@sveltejs/kit';
import { TZ } from '$app/env/private';
import {
	addMonths,
	compareMonths,
	formatMonth,
	monthText,
	parseDate,
	parseMonth,
	todayIn,
	type YearMonth
} from '#lib/domain/dates.ts';
import { formatCents } from '#lib/domain/money.ts';
import { db } from '#lib/server/db/index.ts';
import { readId, textField } from '#lib/server/form-data.ts';
import { monthOptions } from '#lib/server/month-options.ts';
import { listAccountMonths } from '#lib/server/services/accounts.ts';
import { orderCategories } from '#lib/server/services/categories.ts';
import { getExpectedMonth } from '#lib/server/services/expected.ts';
import { getMonthSummary, listYearsInUse } from '#lib/server/services/month.ts';
import {
	listOpenSections,
	listPageSections,
	orderPageSections
} from '#lib/server/services/page-sections.ts';
import { getPreferences, saveCountReimbursable } from '#lib/server/services/preferences.ts';
import {
	getMonthStart,
	removeMonthStart,
	saveMonthStart
} from '#lib/server/services/running-total.ts';
import { readStartForm } from '#lib/server/start-form.ts';
import type { Actions, PageServerLoad } from './$types';

/** The month as it appears in addresses, or null past the ends of the calendar. */
function linkTo(period: YearMonth): string | null {
	const text = monthText(period);
	return parseMonth(text) && text;
}

export const load: PageServerLoad = ({ url, locals }) => {
	if (!locals.user) redirect(303, '/login');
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
	orderCategories: async ({ request, locals }) => {
		if (!locals.user) redirect(303, '/login');
		const ids = textField(await request.formData(), 'order')
			.split(' ')
			.map(readId);
		if (
			!orderCategories(
				db,
				locals.user.id,
				ids.filter((id) => id !== null)
			)
		) {
			return fail(400, {});
		}
		return {};
	},
	orderSections: async ({ request, locals }) => {
		if (!locals.user) redirect(303, '/login');
		const wanted = textField(await request.formData(), 'order').split(' ');
		return orderPageSections(db, locals.user.id, wanted) ? {} : fail(400, {});
	},
	countReimbursable: async ({ request, locals }) => {
		if (!locals.user) redirect(303, '/login');
		const form = await request.formData();
		saveCountReimbursable(db, locals.user.id, form.has('countReimbursable'));
		return {};
	},
	saveStart: async ({ request, locals }) => {
		if (!locals.user) redirect(303, '/login');
		const { values, input } = readStartForm(await request.formData());
		const result = saveMonthStart(db, input, locals.user.id);
		if (!result.ok) return fail(400, { values, errors: result.errors });
		return { message: `Saved ${describe(result.month, result.balanceCents)}.` };
	},
	removeStart: async ({ request, locals }) => {
		if (!locals.user) redirect(303, '/login');
		const { month } = readStartForm(await request.formData()).input;
		const removed = month && removeMonthStart(db, month);
		if (!month || removed === null) {
			return fail(404, { problem: 'That starting balance has already been removed.' });
		}
		// Says what it was, so a mistaken tap can be put right
		return { message: `Removed ${describe(month, removed)}.` };
	}
} satisfies Actions;

/** "the January 2027 starting balance: $500" */
const describe = (month: YearMonth, balanceCents: number) =>
	`the ${formatMonth(month)} starting balance: ${formatCents(balanceCents)}`;
