import { fail, redirect, type Action } from '@sveltejs/kit';
import { formatMonth, type YearMonth } from '../domain/dates.ts';
import { formatCents } from '../domain/money.ts';
import { db } from './db/index.ts';
import { readId, textField } from './form-data.ts';
import { orderCategories } from './services/categories.ts';
import { saveCountReimbursable } from './services/preferences.ts';
import { removeMonthStart, saveMonthStart } from './services/running-total.ts';
import { readStartForm } from './start-form.ts';

// What can be changed on both the Month page and the desktop's Overview

export const monthActions = {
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
} satisfies Record<string, Action>;

/** "the January 2027 starting balance: $500" */
const describe = (month: YearMonth, balanceCents: number) =>
	`the ${formatMonth(month)} starting balance: ${formatCents(balanceCents)}`;
