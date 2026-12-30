<script lang="ts">
	import { afterNavigate, goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { onMount } from 'svelte';
	import {
		DOUBLE_TAP_MS,
		placeOf,
		readPlaces,
		savePlaces,
		tabOf,
		type Tab,
		type TabPlaces
	} from '#lib/tab-memory.ts';

	const linkClass =
		'flex min-h-14 min-w-11 touch-manipulation flex-auto flex-col items-center justify-center gap-0.5 text-xs font-medium text-stone-600 [&[aria-current]]:text-emerald-800 dark:text-stone-400 dark:[&[aria-current]]:text-emerald-400';

	const current = (id: string) => (page.route.id === id ? 'page' : undefined);

	/** Marks the tab on the pages below it too, though those aren't the page it links to. */
	function currentSettings(): 'page' | 'true' | undefined {
		const id = page.route.id;
		return id?.startsWith('/(app)/settings/') ? 'true' : current('/(app)/settings');
	}

	let places = $state.raw<TabPlaces>({});

	function remember() {
		const tab = tabOf(page.url.pathname);
		const place = placeOf(page.url);
		if (!tab || !place) return;
		places = { ...places, [tab]: place };
		savePlaces(places);
	}

	onMount(() => {
		places = readPlaces();
		remember();
	});
	afterNavigate(({ type }) => {
		// `onMount` reads what was saved first
		if (type !== 'enter') remember();
	});

	/** Where a tab leads: where it was left, or its start before there is anything to return to. */
	function hrefOf(tab: Tab): string {
		// From a page inside Settings, its tab leads back up to the list
		if (tab === '/settings' && tabOf(page.url.pathname) === tab) return tab;
		return places[tab] ?? tab;
	}

	let lastTap: { tab: Tab; time: number } | null = null;

	/** A double tap goes to the tab's start, such as the current month. */
	function tap(event: MouseEvent, tab: Tab) {
		// These open it somewhere else
		if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
		const isDouble = lastTap?.tab === tab && event.timeStamp - lastTap.time < DOUBLE_TAP_MS;
		lastTap = isDouble ? null : { tab, time: event.timeStamp };
		// SvelteKit follows a link only after the next repaint, so the first tap of two could finish
		// last. Going there directly keeps them in order.
		event.preventDefault();
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- the app is always at the root
		void goto(isDouble ? tab : hrefOf(tab));
	}
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- the app is always at the root of its address -->
<!-- Both sides are equally wide, which keeps Add in the middle. Within a side, tabs share the spare
     width instead of being equal, because "Transactions" needs more than half on a narrow phone. -->
<nav
	aria-label="Main"
	class="fixed inset-x-0 bottom-0 z-10 border-t border-stone-200 bg-white pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] dark:border-stone-800 dark:bg-stone-900"
>
	<div class="mx-auto grid max-w-2xl grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center">
		<div class="flex">
			<a
				href={hrefOf('/month')}
				onclick={(event) => tap(event, '/month')}
				aria-current={current('/(app)/month')}
				class={linkClass}
			>
				<svg
					viewBox="0 0 24 24"
					class="size-6"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					stroke-linecap="round"
					stroke-linejoin="round"
					aria-hidden="true"
				>
					<path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4" />
				</svg>
				Month
			</a>
			<a
				href={hrefOf('/year')}
				onclick={(event) => tap(event, '/year')}
				aria-current={current('/(app)/year')}
				class={linkClass}
			>
				<svg
					viewBox="0 0 24 24"
					class="size-6"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					stroke-linecap="round"
					stroke-linejoin="round"
					aria-hidden="true"
				>
					<path d="M4 20h16M7 16v-5M12 16V5M17 16V9" />
				</svg>
				Year
			</a>
		</div>
		<a
			href={resolve('/(app)/transactions/new')}
			aria-current={current('/(app)/transactions/new')}
			class="mx-1 flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-full bg-emerald-800 px-3 font-medium text-white hover:bg-emerald-900 min-[400px]:mx-2 min-[400px]:px-5"
		>
			<svg
				viewBox="0 0 24 24"
				class="size-5"
				fill="none"
				stroke="currentColor"
				stroke-width="2.5"
				stroke-linecap="round"
				aria-hidden="true"
			>
				<path d="M12 5v14M5 12h14" />
			</svg>
			<span class="max-[359px]:sr-only">Add</span>
		</a>
		<div class="flex">
			<a
				href={hrefOf('/transactions')}
				onclick={(event) => tap(event, '/transactions')}
				aria-current={current('/(app)/transactions')}
				class={linkClass}
			>
				<svg
					viewBox="0 0 24 24"
					class="size-6"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					stroke-linecap="round"
					aria-hidden="true"
				>
					<path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01" />
				</svg>
				Transactions
			</a>
			<a
				href={hrefOf('/settings')}
				onclick={(event) => tap(event, '/settings')}
				aria-current={currentSettings()}
				class={linkClass}
			>
				<svg
					viewBox="0 0 24 24"
					class="size-6"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					stroke-linecap="round"
					aria-hidden="true"
				>
					<path d="M4 7h8M18 7h2M4 17h2M12 17h8" />
					<circle cx="15" cy="7" r="2.5" />
					<circle cx="9" cy="17" r="2.5" />
				</svg>
				Settings
			</a>
		</div>
	</div>
</nav>
