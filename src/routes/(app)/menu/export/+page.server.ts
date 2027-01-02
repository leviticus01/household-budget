import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

/** Why `/export/database` sent someone back here instead of a file. */
const PROBLEMS: Record<string, string> = {
	password: 'That is not your password.',
	blocked: 'Too many wrong passwords. Try again in 15 minutes.',
	failed: 'The copy could not be made. The budget itself is unchanged.'
};

export const load: PageServerLoad = ({ locals, url }) => {
	if (!locals.user) redirect(303, '/login');
	const reason = url.searchParams.get('problem') ?? '';
	return {
		username: locals.user.username,
		problem: Object.hasOwn(PROBLEMS, reason) ? PROBLEMS[reason] : null
	};
};
