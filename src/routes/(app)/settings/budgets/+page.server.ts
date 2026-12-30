import { fail, redirect } from '@sveltejs/kit';
import { TZ } from '$app/env/private';
import { canUsePercent, formatPlan } from '#lib/domain/budgets.ts';
import { formatMonth, parseDate, parseYear, todayIn, yearsBeside } from '#lib/domain/dates.ts';
import { sectionOf } from '#lib/domain/month.ts';
import { db } from '#lib/server/db/index.ts';
import { readId, textField } from '#lib/server/form-data.ts';
import { MONTHS } from '#lib/server/month-options.ts';
import {
	copyBudgets,
	listBudgets,
	listBudgetsToCopy,
	listBudgetYears,
	removeMonthBudget,
	saveBudget,
	saveMonthBudget
} from '#lib/server/services/budgets.ts';
import { listCategories } from '#lib/server/services/categories.ts';
import { readPlanForm } from '#lib/server/settings-forms.ts';
import type { Actions, PageServerLoad } from './$types';

/** The year in the address, or null if there isn't a real one. */
const readYear = (url: URL) => parseYear(url.searchParams.get('year') ?? '');

/** This year, or the first year with budgets if that is still to come. */
function defaultYear(): number {
	const { year } = parseDate(todayIn(TZ));
	return Math.max(year, listBudgetYears(db)[0] ?? year);
}

export const load: PageServerLoad = ({ url, locals }) => {
	if (!locals.user) redirect(303, '/login');
	const year = readYear(url) ?? defaultYear();
	const today = parseDate(todayIn(TZ));
	return {
		year,
		beside: yearsBeside(year),
		/** Where the list of months starts: this month, in the current year. */
		startMonth: year === today.year ? today.month : 1,
		copyCount: listBudgetsToCopy(db, year).length,
		rows: listBudgets(db, locals.user.id, year).map((row) => ({
			...row,
			list: sectionOf(row.category),
			canUsePercent: canUsePercent(row.category.kind)
		})),
		editingId: readId(url.searchParams.get('edit'))
	};
};

const inWords = new Intl.ListFormat('en-US', { type: 'conjunction' });
const monthName = (year: number, month: number) => formatMonth({ year, month });
/** "March and April" */
const monthList = (months: number[]) =>
	inWords.format(months.map((month) => monthName(2000, month).split(' ')[0]));

export const actions = {
	save: async ({ request, url }) => {
		const year = readYear(url) ?? defaultYear();
		const { values, input, month } = readPlanForm(await request.formData(), year);
		const categoryId = input.categoryId;
		const result = saveBudget(db, input, month);
		if (!result.ok) {
			return fail(400, { failed: { categoryId, form: 'year', values }, errors: result.errors });
		}
		const when = month === 1 ? `all of ${year}` : `${monthName(year, month)} on`;
		const { name, plan, monthsUnchanged: own } = result;
		const kept =
			own.length > 0
				? ` ${monthList(own)} still ${own.length === 1 ? 'has its' : 'have their'} own.`
				: '';
		return {
			categoryId,
			message: `Saved ${name}: ${formatPlan(plan)}, for ${when}.${kept}`
		};
	},
	saveMonth: async ({ request, url }) => {
		const year = readYear(url) ?? defaultYear();
		const { values, input, month } = readPlanForm(await request.formData(), year);
		const categoryId = input.categoryId;
		const result = saveMonthBudget(db, input, month);
		if (!result.ok) {
			return fail(400, { failed: { categoryId, form: 'month', values }, errors: result.errors });
		}
		return {
			categoryId,
			message: `Saved ${result.name}: ${formatPlan(result.plan)}, for ${monthName(year, month)} only.`
		};
	},
	removeMonth: async ({ request, url }) => {
		const year = readYear(url) ?? defaultYear();
		const form = await request.formData();
		const categoryId = readId(textField(form, 'id'));
		const month = readId(textField(form, 'month'));
		const removed =
			categoryId && month && MONTHS.includes(month)
				? removeMonthBudget(db, categoryId, { year, month })
				: null;
		if (!categoryId || !month || !removed) {
			return fail(404, { categoryId, problem: 'That month’s budget has already been removed.' });
		}
		const name = listCategories(db).find((c) => c.id === categoryId)?.name ?? 'category';
		// Says what it was, so a mistaken tap can be put right
		return {
			categoryId,
			message: `Removed ${name}'s own budget for ${monthName(year, month)}: ${formatPlan(removed)}.`
		};
	},
	copy: ({ url }) => {
		const year = readYear(url) ?? defaultYear();
		const count = copyBudgets(db, year);
		if (count === 0) {
			return fail(400, { categoryId: null, problem: `There is nothing left to copy to ${year}.` });
		}
		return {
			categoryId: null,
			message: `Copied ${count === 1 ? '1 budget' : `${count} budgets`} from ${year - 1}.`
		};
	}
} satisfies Actions;
