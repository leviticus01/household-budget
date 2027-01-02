import { redirect } from '@sveltejs/kit';
import { accountActions } from '#lib/server/account-actions.ts';
import { db } from '#lib/server/db/index.ts';
import { readId } from '#lib/server/form-data.ts';
import { listAccountsForSettings } from '#lib/server/services/accounts.ts';
import { bothListsFor } from '#lib/server/wide.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ url, locals, cookies }) => {
	if (!locals.user) redirect(303, '/login');
	bothListsFor('account', url, cookies);
	return {
		accounts: listAccountsForSettings(db),
		isAdding: url.searchParams.has('add'),
		editingId: readId(url.searchParams.get('edit'))
	};
};

export const actions = accountActions satisfies Actions;
