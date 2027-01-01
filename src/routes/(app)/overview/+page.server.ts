import { redirect } from '@sveltejs/kit';
import { TZ } from '$app/env/private';
import {
	addMonths,
	compareMonths,
	formatMonth,
	monthText,
	parseDate,
	parseMonth,
	parseYear,
	todayIn,
	yearProgress,
	type YearMonth
} from '#lib/domain/dates.ts';
import { db } from '#lib/server/db/index.ts';
import { monthActions } from '#lib/server/month-actions.ts';
import { linkTo, monthOptions } from '#lib/server/month-options.ts';
import { listAccountMonths } from '#lib/server/services/accounts.ts';
import { getExpectedMonth, getExpectedYear } from '#lib/server/services/expected.ts';
import { getMonthSummary, listYearsInUse } from '#lib/server/services/month.ts';
import { getPreferences } from '#lib/server/services/preferences.ts';
import { getMonthStart } from '#lib/server/services/running-total.ts';
import { getYearSummary } from '#lib/server/services/year.ts';
import type { Actions, PageServerLoad } from './$types';

/** The month to show: the one asked for, or the one nearest today in the year asked for. */
function readPeriod(params: URLSearchParams, current: YearMonth): YearMonth {
	const month = parseMonth(params.get('month') ?? '');
	if (month) return month;
	const year = parseYear(params.get('year') ?? '');
	if (year === null || year === current.year) return current;
	return { year, month: year < current.year ? 12 : 1 };
}

export const load: PageServerLoad = ({ url, locals }) => {
	if (!locals.user) redirect(303, '/login');
	const userId = locals.user.id;
	const today = todayIn(TZ);
	const current = parseDate(today);
	const period = readPeriod(url.searchParams, current);
	const { year } = period;
	const years = new Set([...listYearsInUse(db), current.year, year]);
	const { showExpected, showRearrange } = getPreferences(db, userId);

	return {
		month: monthText(period),
		monthName: formatMonth(period),
		year,
		isFuture: compareMonths(period, current) > 0,
		picker: {
			previous: linkTo(addMonths(period, -1)),
			next: linkTo(addMonths(period, 1)),
			years: monthOptions(years)
		},
		/** The last day that the year's figures cover, for links to the same transactions. */
		lastDay: year === current.year ? today : `${year}-12-31`,
		summary: getMonthSummary(db, period, today, userId),
		yearSummary: getYearSummary(db, year, today, userId),
		/** How much of the year has passed, in the current one. */
		progress: year === current.year ? yearProgress(today) : null,
		/** The same with everything still expected, for someone who has that switched on. */
		expected: showExpected ? getExpectedMonth(db, period, today, userId) : null,
		expectedYear: showExpected ? getExpectedYear(db, year, today, userId) : null,
		accounts: listAccountMonths(db, period),
		start: getMonthStart(db, period),
		/** Whether the running total's starting balance is being entered. */
		isEditingStart: url.searchParams.has('start'),
		/** Whether categories are being put in a different order. */
		isArranging: url.searchParams.has('arrange') && showRearrange
	};
};

export const actions = monthActions satisfies Actions;
