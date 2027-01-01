// The desktop layout starts at Tailwind's `lg`. CSS handles most of it, but a page that is built
// differently there needs to know before it is sent, so the browser says so in a cookie.

export const WIDE_QUERY = '(min-width: 64rem)';
export const WIDE_COOKIE = 'wide';

/**
 * Where a page's counterpart in the other layout is, or null when it already suits the window.
 * Overview takes the place of Month and Year on desktop, and shows the same period.
 */
export function counterpart(
	url: { pathname: string; search: string; searchParams: Pick<URLSearchParams, 'has'> },
	isWide: boolean
): string | null {
	const { pathname, search, searchParams } = url;
	if (isWide) return pathname === '/month' || pathname === '/year' ? `/overview${search}` : null;
	if (pathname !== '/overview') return null;
	return `${searchParams.has('year') && !searchParams.has('month') ? '/year' : '/month'}${search}`;
}
