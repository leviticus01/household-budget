import { fail, redirect } from '@sveltejs/kit';
import { TZ } from '$app/env/private';
import { formatDay, formatMonth, monthOf, parseMonth, todayIn } from '#lib/domain/dates.ts';
import { ALL_MONTHS } from '#lib/transaction-search.ts';
import { askAbout } from '#lib/server/after-adding.ts';
import { db } from '#lib/server/db/index.ts';
import { readId, textField } from '#lib/server/form-data.ts';
import { listAccounts } from '#lib/server/services/accounts.ts';
import { listCategoriesFor } from '#lib/server/services/categories.ts';
import {
	discardExpected,
	enterExpected,
	listWaiting,
	markExpected,
	restoreExpected
} from '#lib/server/services/expected.ts';
import { getPreferences } from '#lib/server/services/preferences.ts';
import {
	countTransactions,
	deleteTransaction,
	FLAGS,
	listPeople,
	listTransactionMonths,
	listTransactions,
	setFlag,
	suggestDescriptions,
	totalTransactions,
	updateTransaction
} from '#lib/server/services/transactions.ts';
import {
	PAGE_SIZE,
	readSearch,
	readSince,
	readView,
	sinceFilter,
	sinceValues
} from '#lib/server/transaction-filters.ts';
import { readTransactionForm } from '#lib/server/transaction-form.ts';
import type { Actions, PageServerLoad } from './$types';

const ALREADY_DELETED = 'That transaction has already been deleted.';

const label = (month: string) => {
	const parsed = parseMonth(month);
	return parsed ? formatMonth(parsed) : month;
};

/** Every month with something in it, plus the current one and the one being shown. */
function monthsToOffer(used: string[], today: string, shown: string) {
	const months = new Set([...used, monthOf(today)]);
	if (shown !== ALL_MONTHS) months.add(shown);
	return [
		{ value: ALL_MONTHS, label: 'All months' },
		...[...months]
			.sort()
			.reverse()
			.map((value) => ({ value, label: label(value) }))
	];
}

/**
 * Which transactions to list, and the address that lists them, for each view. `filters` say the
 * same in the desktop table's terms, which has no Recent: it is a range of dates there.
 */
function listFor(params: URLSearchParams, today: string) {
	const view = readView(params);
	if (view === 'todo') {
		return { view, search: 'view=todo', ...listTransactions(db, { isToDo: true }) };
	}
	const used = listTransactionMonths(db);
	if (view === 'search') {
		const { values, errors, filters, limit, filterSearch, search } = readSearch(params);
		const { rows, total } = listTransactions(db, filters, limit);
		return {
			view,
			search,
			rows,
			total,
			moreSearch: total > rows.length ? `${filterSearch}&show=${limit + PAGE_SIZE}` : null,
			filters: values,
			errors,
			isFiltered: filterSearch !== 'view=search',
			months: monthsToOffer(used, today, values.month),
			totals: totalTransactions(db, filters)
		};
	}
	const since = readSince(params, today);
	const isUsual = since === readSince(new URLSearchParams(), today);
	// The next month back that has anything in it
	const earlier = used.find((month) => month < since);
	return {
		view,
		search: isUsual ? 'view=recent' : `view=recent&since=${since}`,
		...listTransactions(db, sinceFilter(since)),
		since: label(since),
		earlier: earlier ? { label: label(earlier), search: `view=recent&since=${earlier}` } : null,
		filters: sinceValues(since),
		months: monthsToOffer(used, today, ALL_MONTHS),
		totals: totalTransactions(db, sinceFilter(since))
	};
}

export const load: PageServerLoad = ({ url, locals }) => {
	if (!locals.user) redirect(303, '/login');
	const today = todayIn(TZ);
	const { rows, ...list } = listFor(url.searchParams, today);
	const { showExpected, showAddedBy } = getPreferences(db, locals.user.id);
	// Set just after adding a transaction that looks like an expected one, or a repayment that has
	// the same amount as an expense still owed
	const expectedId = readId(url.searchParams.get('match'));
	const repaymentId = readId(url.searchParams.get('repaid'));
	const match = expectedId ? askAbout(db, expectedId, showExpected).match : null;
	const repaid = repaymentId ? askAbout(db, repaymentId, showExpected).repaid : [];
	return {
		list,
		/** Whether to name who entered each transaction. */
		showAddedBy,
		/** Expected transactions that are due. Empty for someone who has them switched off. */
		waiting: showExpected ? listWaiting(db, today) : [],
		/** Transactions that are pending or owed, which To-Do lists after those. */
		toDoTransactions: countTransactions(db, { isToDo: true }),
		match,
		/** Expenses that the repayment just added may have paid back. */
		repaid,
		/** Who to offer in the desktop table's Added by filter. */
		people: listPeople(db),
		rows: rows.map((row) => ({ ...row, day: formatDay(row.date) })),
		editingId: readId(url.searchParams.get('edit')),
		accounts: listAccounts(db),
		categories: listCategoriesFor(db, locals.user.id),
		suggestions: suggestDescriptions(db)
	};
};

/** Says what a tick now means. */
const FLAG_MESSAGES = {
	pending: { on: 'is pending again', off: 'is no longer pending' },
	reimbursed: { on: 'is reimbursed', off: 'is waiting to be reimbursed again' }
};

const NOT_OPEN = 'That expected transaction has been dealt with or changed since.';

/** Which date of which expected transaction a form is about. */
function readExpected(form: FormData): { id: number; date: string } {
	// Zero is never a row, so it is refused as no longer open
	return { id: readId(textField(form, 'id')) ?? 0, date: textField(form, 'date') };
}

export const actions = {
	createExpected: async ({ request, locals }) => {
		if (!locals.user) redirect(303, '/login');
		const { id, date } = readExpected(await request.formData());
		const result = enterExpected(db, id, date, locals.user.id);
		if (!result.ok) {
			return fail(400, {
				problem:
					result.reason === 'invalid' ? 'It needs a change first. Tap Edit instead.' : NOT_OPEN
			});
		}
		return { done: `Transaction created on ${formatDay(date)}.` };
	},
	discardExpected: async ({ request }) => {
		const { id, date } = readExpected(await request.formData());
		const description = discardExpected(db, id, date);
		if (description === null) return fail(404, { problem: NOT_OPEN });
		return {
			done: `“${description}” discarded for ${formatDay(date)}.`,
			undoDiscard: { id, date }
		};
	},
	restoreExpected: async ({ request }) => {
		const { id, date } = readExpected(await request.formData());
		if (!restoreExpected(db, id, date)) return fail(404, { problem: NOT_OPEN });
		return { done: 'Put back.' };
	},
	/** Yes to whether the transaction just added is an expected one. */
	match: async ({ request }) => {
		const form = await request.formData();
		const { id, date } = readExpected(form);
		const match = markExpected(db, readId(textField(form, 'transactionId')) ?? 0, id, date);
		if (!match) return fail(404, { problem: NOT_OPEN });
		return { message: `“${match.description}” for ${formatDay(date)} is marked as entered.` };
	},
	update: async ({ request }) => {
		const form = await request.formData();
		const id = readId(textField(form, 'id'));
		const { values, input } = readTransactionForm(form);
		const result = id ? updateTransaction(db, id, input) : null;
		if (id && result && !result.ok && result.reason === 'invalid') {
			return fail(400, { failed: { id, values }, errors: result.errors });
		}
		if (!result?.ok) return fail(404, { problem: ALREADY_DELETED });
		// An edit can move it out of the filters being shown, so say where it went
		return { message: `Saved “${input.description.trim()}” on ${formatDay(input.date)}.` };
	},
	/** One tick in To-Do. It disappears from the list, so the answer says how to put it back. */
	flag: async ({ request }) => {
		const form = await request.formData();
		const id = readId(textField(form, 'id'));
		const flag = FLAGS.find((name) => name === textField(form, 'flag'));
		const isOn = form.has('isOn');
		if (!id || !flag) return fail(400, { problem: 'Reload the page and try again.' });
		const description = setFlag(db, id, flag, isOn);
		if (description === null) {
			return fail(404, { problem: 'That transaction has been changed or deleted since.' });
		}
		return {
			done: `“${description}” ${FLAG_MESSAGES[flag][isOn ? 'on' : 'off']}.`,
			undo: form.has('isUndo') ? null : { id, flag, isOn: !isOn }
		};
	},
	delete: async ({ request }) => {
		const id = readId(textField(await request.formData(), 'id'));
		if (!id || !deleteTransaction(db, id)) return fail(404, { problem: ALREADY_DELETED });
		return { message: 'Transaction deleted.' };
	}
} satisfies Actions;
