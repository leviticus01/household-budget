import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

// A page without a server load would skip the session check when opened from a link
export const load: PageServerLoad = ({ locals }) => {
	if (!locals.user) redirect(303, '/login');
};
