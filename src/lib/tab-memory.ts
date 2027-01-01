// Each tab of the bottom bar reopens where it was left. Only what says where someone was is kept:
// an open edit form or rearranging isn't, because it may no longer make sense later.

/** The tabs that are remembered, by route, with the parts of the address worth keeping. */
const TABS = {
	'/month': ['month'],
	'/year': ['year'],
	/** Month and Year together, on desktop. */
	'/overview': ['month', 'year'],
	'/transactions': [
		'view',
		'since',
		'month',
		'sort',
		'account',
		'category',
		'q',
		'from',
		'to',
		'min',
		'max',
		'pending',
		'reimbursed',
		'flags',
		'by',
		'description',
		'notes',
		'show'
	],
	'/menu': ['year']
} as const;

export type Tab = keyof typeof TABS;
export type TabPlaces = Partial<Record<Tab, string>>;

/** A second tap within this many milliseconds makes a double tap. */
export const DOUBLE_TAP_MS = 400;

/** Which tab an address belongs to. Adding a transaction has its own button, and isn't in a tab. */
export function tabOf(pathname: string): Tab | null {
	if (pathname.startsWith('/menu/')) return '/menu';
	return Object.hasOwn(TABS, pathname) ? (pathname as Tab) : null;
}

/** The address to reopen a tab at, or null for a page outside the tabs. */
export function placeOf(url: {
	pathname: string;
	searchParams: Pick<URLSearchParams, 'get'>;
}): string | null {
	const tab = tabOf(url.pathname);
	if (!tab) return null;
	const kept = new URLSearchParams();
	for (const name of TABS[tab]) {
		const value = url.searchParams.get(name);
		if (value) kept.set(name, value);
	}
	return kept.size > 0 ? `${url.pathname}?${kept}` : url.pathname;
}

// The browser forgets this when the tab or app is closed, so opening it again starts afresh
const KEY = 'tab-places';

export function readPlaces(): TabPlaces {
	const places: TabPlaces = {};
	try {
		const saved: unknown = JSON.parse(sessionStorage.getItem(KEY) ?? '{}');
		for (const place of Object.values(saved ?? {})) {
			// Reading it back as an address keeps out anything that isn't one of the tabs
			const url = new URL(String(place), location.origin);
			const tab = tabOf(url.pathname);
			const checked = placeOf(url);
			if (url.origin === location.origin && tab && checked) places[tab] = checked;
		}
	} catch {
		// Damaged or blocked storage only means the tabs start at the beginning
	}
	return places;
}

export function savePlaces(places: TabPlaces): void {
	try {
		sessionStorage.setItem(KEY, JSON.stringify(places));
	} catch {
		// It still works until the page is reloaded
	}
}

const SEARCH_KEY = 'search-place';

/** Where Search was left, to return to from the other views of the Transactions page. */
export function readSearchPlace(): string | null {
	try {
		const url = new URL(sessionStorage.getItem(SEARCH_KEY) ?? '', location.origin);
		return url.origin === location.origin && tabOf(url.pathname) === '/transactions'
			? placeOf(url)
			: null;
	} catch {
		return null;
	}
}

export function saveSearchPlace(url: Parameters<typeof placeOf>[0]): void {
	const place = placeOf(url);
	try {
		if (place) sessionStorage.setItem(SEARCH_KEY, place);
	} catch {
		// Search then starts empty
	}
}

/** Signing out must not leave the next person where this one was. */
export function forgetPlaces(): void {
	try {
		sessionStorage.removeItem(KEY);
		sessionStorage.removeItem(SEARCH_KEY);
	} catch {
		// Nothing could have been saved either
	}
}
