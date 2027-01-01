import { redirect, type Cookies } from '@sveltejs/kit';
import { counterpart, WIDE_COOKIE } from '../wide.ts';

/** Whether this browser's window last had the desktop layout. */
export const wasWide = (cookies: Cookies): boolean => cookies.get(WIDE_COOKIE) === '1';

/** Sends a desktop window from Month or Year to the same period in Overview. */
export function overviewFor(url: URL, cookies: Cookies): void {
	const place = counterpart(url, wasWide(cookies));
	if (place) redirect(303, place);
}
