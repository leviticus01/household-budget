import { createContext, onMount, untrack } from 'svelte';
import { WIDE_COOKIE, WIDE_QUERY } from '#lib/wide.ts';

const YEAR_IN_SECONDS = 365 * 24 * 60 * 60;

/** Whether the window has the desktop layout. The server's guess comes from the last visit. */
export class WideWindow {
	isWide = $state(false);

	constructor(guess: () => boolean) {
		this.isWide = untrack(guess);
		onMount(() => {
			const query = matchMedia(WIDE_QUERY);
			const update = () => {
				this.isWide = query.matches;
				const secure = location.protocol === 'https:' ? '; secure' : '';
				document.cookie = `${WIDE_COOKIE}=${query.matches ? 1 : 0}; path=/; max-age=${YEAR_IN_SECONDS}; samesite=lax${secure}`;
			};
			update();
			query.addEventListener('change', update);
			return () => query.removeEventListener('change', update);
		});
	}
}

export const [useWideWindow, provideWideWindow] = createContext<WideWindow>();
