import { redirect } from '@sveltejs/kit';
import { HOME_SCREENS } from '#lib/domain/preferences.ts';
import { db } from '#lib/server/db/index.ts';
import { getPreferences } from '#lib/server/services/preferences.ts';
import { wasWide } from '#lib/server/wide.ts';
import { counterpart } from '#lib/wide.ts';
import type { PageServerLoad } from './$types';

/** Opens the screen this person chose. Links to a month from before it had its own address still work. */
export const load: PageServerLoad = ({ url, locals, cookies }) => {
	if (!locals.user) redirect(303, '/login');
	if (url.searchParams.has('month')) redirect(303, `/month${url.search}`);
	const { path } = HOME_SCREENS[getPreferences(db, locals.user.id).homeScreen];
	// Straight there, rather than through the phone's page
	redirect(303, counterpart(new URL(path, url), wasWide(cookies)) ?? path);
};
