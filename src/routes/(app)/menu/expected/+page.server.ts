import { fail, redirect } from '@sveltejs/kit';
import { TZ } from '$app/env/private';
import { todayIn } from '#lib/domain/dates.ts';
import { db } from '#lib/server/db/index.ts';
import { readId, textField } from '#lib/server/form-data.ts';
import { listAccounts } from '#lib/server/services/accounts.ts';
import { listCategoriesFor } from '#lib/server/services/categories.ts';
import {
	createExpected,
	deleteExpected,
	listExpected,
	restoreExpected,
	updateExpected
} from '#lib/server/services/expected.ts';
import { saveShowExpected } from '#lib/server/services/preferences.ts';
import { readExpectedForm } from '#lib/server/settings-forms.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ url, locals }) => {
	if (!locals.user) redirect(303, '/login');
	const today = todayIn(TZ);
	return {
		today,
		expected: listExpected(db, today),
		accounts: listAccounts(db).filter((a) => a.active),
		categories: listCategoriesFor(db, locals.user.id).filter((c) => c.active),
		isAdding: url.searchParams.has('add'),
		editingId: readId(url.searchParams.get('edit'))
	};
};

const ALREADY_DELETED = 'That expected transaction has already been deleted.';

export const actions = {
	show: async ({ request, locals }) => {
		if (!locals.user) redirect(303, '/login');
		saveShowExpected(db, locals.user.id, (await request.formData()).has('showExpected'));
		return {};
	},
	create: async ({ request }) => {
		const { values, input } = readExpectedForm(await request.formData());
		const result = createExpected(db, input, todayIn(TZ));
		if (result.ok) return { message: `Added “${result.description}”.` };
		if (result.reason === 'not_found') return fail(404, {});
		return fail(400, { failed: { id: null, values }, errors: result.errors });
	},
	update: async ({ request }) => {
		const form = await request.formData();
		const id = readId(textField(form, 'id'));
		const { values, input } = readExpectedForm(form);
		const result = id ? updateExpected(db, id, input, todayIn(TZ)) : null;
		if (result?.ok) return { message: `Saved “${result.description}”.` };
		if (result?.reason === 'invalid') {
			return fail(400, { failed: { id, values }, errors: result.errors });
		}
		return fail(404, { problem: ALREADY_DELETED });
	},
	restore: async ({ request }) => {
		const form = await request.formData();
		const id = readId(textField(form, 'id'));
		if (!id || !restoreExpected(db, id, textField(form, 'date'))) {
			return fail(404, { problem: 'That date has already been put back.' });
		}
		return { message: 'Put back.' };
	},
	delete: async ({ request }) => {
		const id = readId(textField(await request.formData(), 'id'));
		const description = id && deleteExpected(db, id);
		if (!description) return fail(404, { problem: ALREADY_DELETED });
		return { message: `Deleted “${description}”.` };
	}
} satisfies Actions;
