import { redirect } from '@sveltejs/kit';
import { db } from '#lib/server/db/index.ts';
import { version } from '../../../package.json';
import { getPreferences } from '#lib/server/services/preferences.ts';
import { WIDE_COOKIE } from '#lib/wide.ts';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = ({ locals, cookies }) => {
	// hooks.server.ts already refuses signed-out visitors; this also tells TypeScript
	if (!locals.user) redirect(303, '/login');
	return {
		user: { displayName: locals.user.displayName },
		// Built in, so it is the version that is running and not the one on disk
		version,
		/** Whether this browser's window last had the desktop layout. */
		wasWide: cookies.get(WIDE_COOKIE) === '1',
		preferences: getPreferences(db, locals.user.id)
	};
};
