import { redirect } from '@sveltejs/kit';
import { version } from '../../../../package.json';
import type { PageServerLoad } from './$types';

// A page without a server load would skip the session check when opened from a link
export const load: PageServerLoad = ({ locals }) => {
	if (!locals.user) redirect(303, '/login');
	// Built in, so it is the version that is running and not the one on disk
	return { version };
};
