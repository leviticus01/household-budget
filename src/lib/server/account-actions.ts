import { fail, type RequestEvent } from '@sveltejs/kit';
import { db } from './db/index.ts';
import { readId, textField } from './form-data.ts';
import {
	createAccount,
	deleteAccount,
	setAccountActive,
	updateAccount
} from './services/accounts.ts';
import { archiveOrRestore, deleteUnused } from './settings-actions.ts';
import { readAccountForm } from './settings-forms.ts';

/** For the phone's accounts page, and for the page that has both lists on desktop. */
export const accountActions = {
	create: async ({ request }: RequestEvent) => {
		const values = readAccountForm(await request.formData());
		const result = createAccount(db, values);
		if (result.ok) return { message: `Added ${result.name}.` };
		if (result.reason === 'not_found') return fail(404, {});
		return fail(400, { failed: { id: null, values }, errors: result.errors });
	},
	update: async ({ request }: RequestEvent) => {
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
	archive: async ({ request }: RequestEvent) =>
		archiveOrRestore(await request.formData(), false, (id, active) =>
			setAccountActive(db, id, active)
		),
	restore: async ({ request }: RequestEvent) =>
		archiveOrRestore(await request.formData(), true, (id, active) =>
			setAccountActive(db, id, active)
		),
	delete: async ({ request }: RequestEvent) =>
		deleteUnused(await request.formData(), (id) => deleteAccount(db, id))
};
