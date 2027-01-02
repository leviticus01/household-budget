import { fail, type RequestEvent } from '@sveltejs/kit';
import { db } from './db/index.ts';
import { readId, textField } from './form-data.ts';
import {
	createCategory,
	deleteCategory,
	setCategoryActive,
	updateCategory
} from './services/categories.ts';
import { archiveOrRestore, deleteUnused } from './settings-actions.ts';
import { readCategoryForm } from './settings-forms.ts';

/** For the phone's categories page, and for the page that has both lists on desktop. */
export const categoryActions = {
	create: async ({ request }: RequestEvent) => {
		const values = readCategoryForm(await request.formData());
		const result = createCategory(db, values);
		if (result.ok) return { message: `Added ${result.name}.` };
		if (result.reason === 'not_found') return fail(404, {});
		return fail(400, { failed: { id: null, values }, errors: result.errors });
	},
	update: async ({ request }: RequestEvent) => {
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
	archive: async ({ request }: RequestEvent) =>
		archiveOrRestore(await request.formData(), false, (id, active) =>
			setCategoryActive(db, id, active)
		),
	restore: async ({ request }: RequestEvent) =>
		archiveOrRestore(await request.formData(), true, (id, active) =>
			setCategoryActive(db, id, active)
		),
	delete: async ({ request }: RequestEvent) =>
		deleteUnused(await request.formData(), (id) => deleteCategory(db, id))
};
