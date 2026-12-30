import { fail, redirect } from '@sveltejs/kit';
import { db } from '#lib/server/db/index.ts';
import { readId, textField } from '#lib/server/form-data.ts';
import {
	createCategory,
	deleteCategory,
	listCategoriesForSettings,
	setCategoryActive,
	updateCategory
} from '#lib/server/services/categories.ts';
import { archiveOrRestore, deleteUnused } from '#lib/server/settings-actions.ts';
import { readCategoryForm } from '#lib/server/settings-forms.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ url, locals }) => {
	if (!locals.user) redirect(303, '/login');
	return {
		categories: listCategoriesForSettings(db, locals.user.id),
		isAdding: url.searchParams.has('add'),
		editingId: readId(url.searchParams.get('edit'))
	};
};

export const actions = {
	create: async ({ request }) => {
		const values = readCategoryForm(await request.formData());
		const result = createCategory(db, values);
		if (result.ok) return { message: `Added ${result.name}.` };
		if (result.reason === 'not_found') return fail(404, {});
		return fail(400, { failed: { id: null, values }, errors: result.errors });
	},
	update: async ({ request }) => {
		const form = await request.formData();
		const id = readId(textField(form, 'id'));
		const values = readCategoryForm(form);
		const result = id ? updateCategory(db, id, values) : null;
		if (result?.ok) {
			const removed = result.budgetsRemoved ? ' Budgets it can no longer have were removed.' : '';
			return { message: `Saved ${result.name}.${removed}` };
		}
		if (result?.reason === 'invalid') {
			return fail(400, { failed: { id, values }, errors: result.errors });
		}
		return fail(404, { problem: 'That category has already been deleted.' });
	},
	archive: async ({ request }) =>
		archiveOrRestore(await request.formData(), false, (id, active) =>
			setCategoryActive(db, id, active)
		),
	restore: async ({ request }) =>
		archiveOrRestore(await request.formData(), true, (id, active) =>
			setCategoryActive(db, id, active)
		),
	delete: async ({ request }) =>
		deleteUnused(await request.formData(), (id) => deleteCategory(db, id))
} satisfies Actions;
