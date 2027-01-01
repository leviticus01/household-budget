import { fail, redirect } from '@sveltejs/kit';
import { db } from '#lib/server/db/index.ts';
import { readId, textField } from '#lib/server/form-data.ts';
import {
	createAccount,
	deleteAccount,
	listAccountsForSettings,
	setAccountActive,
	updateAccount
} from '#lib/server/services/accounts.ts';
import { archiveOrRestore, deleteUnused } from '#lib/server/settings-actions.ts';
import { readAccountForm } from '#lib/server/settings-forms.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ url, locals }) => {
	if (!locals.user) redirect(303, '/login');
	return {
		accounts: listAccountsForSettings(db),
		isAdding: url.searchParams.has('add'),
		editingId: readId(url.searchParams.get('edit'))
	};
};

export const actions = {
	create: async ({ request }) => {
		const values = readAccountForm(await request.formData());
		const result = createAccount(db, values);
		if (result.ok) return { message: `Added ${result.name}.` };
		if (result.reason === 'not_found') return fail(404, {});
		return fail(400, { failed: { id: null, values }, errors: result.errors });
	},
	update: async ({ request }) => {
		const form = await request.formData();
		const id = readId(textField(form, 'id'));
		const values = readAccountForm(form);
		const result = id ? updateAccount(db, id, values) : null;
		if (result?.ok) return { message: `Saved ${result.name}.` };
		if (result?.reason === 'invalid') {
			return fail(400, { failed: { id, values }, errors: result.errors });
		}
		return fail(404, { problem: 'That account has already been deleted.' });
	},
	archive: async ({ request }) =>
		archiveOrRestore(await request.formData(), false, (id, active) =>
			setAccountActive(db, id, active)
		),
	restore: async ({ request }) =>
		archiveOrRestore(await request.formData(), true, (id, active) =>
			setAccountActive(db, id, active)
		),
	delete: async ({ request }) =>
		deleteUnused(await request.formData(), (id) => deleteAccount(db, id))
} satisfies Actions;
