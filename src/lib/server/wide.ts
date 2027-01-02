import { redirect, type Cookies } from '@sveltejs/kit';
import { counterpart, WIDE_COOKIE } from '../wide.ts';

/** Whether this browser's window last had the desktop layout. */
export const wasWide = (cookies: Cookies): boolean => cookies.get(WIDE_COOKIE) === '1';

/** Sends a desktop window from Month or Year to the same period in Overview. */
export function overviewFor(url: URL, cookies: Cookies): void {
	const place = counterpart(url, wasWide(cookies));
	if (place) redirect(303, place);
}

/**
 * Sends a desktop window from Accounts or Categories to the page with both, with the same one open.
 * Only on the way in: a window that changes its width must not lose what was typed there.
 */
export function bothListsFor(list: 'account' | 'category', url: URL, cookies: Cookies): void {
	if (!wasWide(cookies)) return;
	const id = url.searchParams.get('edit');
	const search = url.searchParams.has('add')
		? `?add=${list}`
		: id
			? `?${new URLSearchParams({ [list]: id })}`
			: '';
	redirect(303, `/menu/accounts-categories${search}`);
}
