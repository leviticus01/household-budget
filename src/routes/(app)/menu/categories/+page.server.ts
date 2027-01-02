import { redirect } from '@sveltejs/kit';
import { categoryActions } from '#lib/server/category-actions.ts';
import { db } from '#lib/server/db/index.ts';
import { readId } from '#lib/server/form-data.ts';
import { listCategoriesForSettings } from '#lib/server/services/categories.ts';
import { bothListsFor } from '#lib/server/wide.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ url, locals, cookies }) => {
	if (!locals.user) redirect(303, '/login');
	bothListsFor('category', url, cookies);
	return {
		categories: listCategoriesForSettings(db, locals.user.id),
		isAdding: url.searchParams.has('add'),
		editingId: readId(url.searchParams.get('edit'))
	};
};

export const actions = categoryActions satisfies Actions;
