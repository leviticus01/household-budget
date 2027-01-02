import { fail, redirect } from '@sveltejs/kit';
import { PAGE_SECTIONS, YEAR_SECTIONS, yearFieldName } from '#lib/domain/page-sections.ts';
import { db } from '#lib/server/db/index.ts';
import { textField } from '#lib/server/form-data.ts';
import {
	listOpenSections,
	listOpenYearSections,
	listPageSections,
	listYearSections
} from '#lib/server/services/page-sections.ts';
import {
	getPreferences,
	saveCountReimbursable,
	saveDisplay,
	saveQuickSwitch
} from '#lib/server/services/preferences.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => {
	if (!locals.user) redirect(303, '/login');
	return {
		preferences: getPreferences(db, locals.user.id),
		sections: listPageSections(db, locals.user.id),
		open: listOpenSections(db, locals.user.id),
		yearSections: listYearSections(db, locals.user.id),
		openYear: listOpenYearSections(db, locals.user.id)
	};
};

export const actions = {
	// From the desktop's menu, which is on every page
	quick: async ({ request, locals, url }) => {
		if (!locals.user) redirect(303, '/login');
		const name = url.searchParams.get('switch') ?? '';
		const isOn = (await request.formData()).has(name);
		return saveQuickSwitch(db, locals.user.id, name, isOn) ? {} : fail(400, {});
	},
	countReimbursable: async ({ request, locals }) => {
		if (!locals.user) redirect(303, '/login');
		const form = await request.formData();
		saveCountReimbursable(db, locals.user.id, form.has('countReimbursable'));
		return {};
	},
	save: async ({ request, locals }) => {
		if (!locals.user) redirect(303, '/login');
		const form = await request.formData();
		const saved = saveDisplay(db, locals.user.id, {
			theme: textField(form, 'theme'),
			homeScreen: textField(form, 'homeScreen'),
			expenseFigure: textField(form, 'expenseFigure'),
			// A switch that is off isn't sent
			showCharts: form.has('showCharts'),
			showExtraStats: form.has('showExtraStats'),
			showRearrange: form.has('showRearrange'),
			showReimbursableSwitch: form.has('showReimbursableSwitch'),
			showAddedBy: form.has('showAddedBy'),
			openSections: PAGE_SECTIONS.filter((section) => form.has(section)),
			openYearSections: YEAR_SECTIONS.filter((section) => form.has(yearFieldName(section)))
		});
		if (!saved)
			return fail(400, { problem: 'That could not be saved. Reload the page and try again.' });
		return { message: 'Saved.' };
	}
} satisfies Actions;
