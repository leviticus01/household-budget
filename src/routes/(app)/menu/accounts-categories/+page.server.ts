import { fail, isActionFailure, redirect, type RequestEvent } from '@sveltejs/kit';
import { accountActions } from '#lib/server/account-actions.ts';
import { categoryActions } from '#lib/server/category-actions.ts';
import { db } from '#lib/server/db/index.ts';
import { readId } from '#lib/server/form-data.ts';
import { listAccountsForSettings } from '#lib/server/services/accounts.ts';
import { listCategoriesForSettings } from '#lib/server/services/categories.ts';
import type { Actions, PageServerLoad } from './$types';

// Both lists side by side, for desktop

export const load: PageServerLoad = ({ url, locals }) => {
	if (!locals.user) redirect(303, '/login');
	return {
		accounts: listAccountsForSettings(db),
		categories: listCategoriesForSettings(db, locals.user.id),
		adding: url.searchParams.get('add'),
		accountId: readId(url.searchParams.get('account')),
		categoryId: readId(url.searchParams.get('category'))
	};
};

type List = 'account' | 'category';

/** Names each action after its list, and says in the result which list it is about. */
function actionsOf(
	list: List,
	actions: Record<string, (event: RequestEvent) => Promise<object>>
): Record<string, (event: RequestEvent) => Promise<object>> {
	return Object.fromEntries(
		Object.entries(actions).map(([name, action]) => [
			`${list}-${name}`,
			async (event: RequestEvent) => {
				const result = await action(event);
				return isActionFailure(result)
					? fail(result.status, { ...(result.data as unknown as object), list })
					: { ...result, list };
			}
		])
	);
}

export const actions = {
	...actionsOf('account', accountActions),
	...actionsOf('category', categoryActions)
} satisfies Actions;
