import { redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

// The Menu pages were at /settings until 1.2.0. This keeps saved links working.
// To be removed in 2.0.0.
export const GET: RequestHandler = ({ params, url }) => {
	const path = params.path === 'password' ? 'user' : params.path;
	redirect(307, `/menu${path ? `/${path}` : ''}${url.search}`);
};
