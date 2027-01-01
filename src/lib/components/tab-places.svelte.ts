import { afterNavigate } from '$app/navigation';
import { page } from '$app/state';
import { onMount } from 'svelte';
import {
	placeOf,
	readPlaces,
	savePlaces,
	tabOf,
	type Tab,
	type TabPlaces
} from '#lib/tab-memory.ts';

/**
 * Where each tab was left, for the phone's bar and the desktop menu alike. Both are always on the
 * page, with one hidden, so there is one of these for the two. Create it while a component starts.
 */
export class Places {
	#places = $state.raw<TabPlaces>({});

	constructor() {
		onMount(() => {
			this.#places = readPlaces();
			this.#remember();
		});
		afterNavigate(({ type }) => {
			// `onMount` reads what was saved first
			if (type !== 'enter') this.#remember();
		});
	}

	#remember() {
		const tab = tabOf(page.url.pathname);
		const place = placeOf(page.url);
		if (!tab || !place) return;
		this.#places = { ...this.#places, [tab]: place };
		savePlaces(this.#places);
	}

	/** Where a tab was left, or its start before there is anything to return to. */
	of(tab: Tab): string {
		return this.#places[tab] ?? tab;
	}
}
