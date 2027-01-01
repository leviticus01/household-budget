import { fail, redirect } from '@sveltejs/kit';
import { TZ } from '$app/env/private';
import { todayIn } from '#lib/domain/dates.ts';
import { db } from '#lib/server/db/index.ts';
import { readLastAccount, rememberLastAccount } from '#lib/server/last-account.ts';
import { listAccounts } from '#lib/server/services/accounts.ts';
import { listCategoriesFor } from '#lib/server/services/categories.ts';
import { enterExpected, findExpectedFor, findOpen } from '#lib/server/services/expected.ts';
import { getPreferences } from '#lib/server/services/preferences.ts';
import {
	createTransaction,
	findRepaidBy,
	suggestDescriptions
} from '#lib/server/services/transactions.ts';
import { placeOfAdded } from '#lib/server/transaction-filters.ts';
import { readId } from '#lib/server/form-data.ts';
import { readTransactionForm } from '#lib/server/transaction-form.ts';
import { newTransactionValues, savedTransactionValues } from '#lib/transaction-form.ts';
import type { Actions, PageServerLoad } from './$types';

/** The date of an expected transaction being entered with changes, which To-Do puts in the address. */
function readExpected(url: URL): { id: number; date: string } | null {
	const id = readId(url.searchParams.get('expected'));
	return id === null ? null : { id, date: url.searchParams.get('due') ?? '' };
}

export const load: PageServerLoad = ({ cookies, locals, url }) => {
	if (!locals.user) redirect(303, '/login');
	const accounts = listAccounts(db);
	const lastId = readLastAccount(cookies);
	// Only your own accounts: an external one would suit few transactions
	const last = accounts.find((a) => a.id === lastId && a.active && a.type !== 'external');
	const wanted = readExpected(url);
	const expected = wanted && findOpen(db, wanted.id, wanted.date);
	return {
		initial: expected
			? savedTransactionValues({ ...expected, notes: null, reimbursed: false, pending: false })
			: newTransactionValues(todayIn(TZ), last ? String(last.id) : ''),
		accounts,
		categories: listCategoriesFor(db, locals.user.id),
		suggestions: suggestDescriptions(db)
	};
};

export const actions = {
	default: async ({ request, cookies, locals, url }) => {
		if (!locals.user) redirect(303, '/login');
		const { values, input } = readTransactionForm(await request.formData());
		const expected = readExpected(url);
		const result = expected
			? enterExpected(db, expected.id, expected.date, locals.user.id, input)
			: createTransaction(db, input, locals.user.id);
		if (!result.ok && result.reason === 'not_open') {
			return fail(400, {
				values,
				errors: {},
				problem:
					'This expected transaction has been dealt with or changed since. Check Transactions before entering it again.'
			});
		}
		if (!result.ok) {
			return fail(400, { values, errors: result.reason === 'invalid' ? result.errors : {} });
		}
		const account = listAccounts(db).find((a) => a.id === input.accountId);
		if (account && account.type !== 'external') rememberLastAccount(cookies, account.id);
		const asksMatch =
			getPreferences(db, locals.user.id).showExpected && findExpectedFor(db, result.id) !== null;
		// Never both, because money back is never an expected transaction
		const asksRepaid = !asksMatch && findRepaidBy(db, result.id).length > 0;
		const question = asksMatch ? 'match' : asksRepaid ? 'repaid' : null;
		redirect(303, placeOfAdded(input.date, result.id, todayIn(TZ), question));
	}
} satisfies Actions;
