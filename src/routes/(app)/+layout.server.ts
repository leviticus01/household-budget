import { redirect } from '@sveltejs/kit';
import { db } from '#lib/server/db/index.ts';
import { getPreferences } from '#lib/server/services/preferences.ts';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = ({ locals }) => {
	// hooks.server.ts already refuses signed-out visitors; this also tells TypeScript
	if (!locals.user) redirect(303, '/login');
	return {
		user: { displayName: locals.user.displayName },
		preferences: getPreferences(db, locals.user.id)
	};
};
