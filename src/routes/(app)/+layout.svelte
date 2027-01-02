<script lang="ts">
	import { resolve } from '$app/paths';
	import { Banner, provideBanner, type Done } from '#lib/components/banner.svelte.ts';
	import BannerView from '#lib/components/BannerView.svelte';
	import BottomNav from '#lib/components/BottomNav.svelte';
	import SideMenu from '#lib/components/SideMenu.svelte';
	import { Places } from '#lib/components/tab-places.svelte.ts';
	import SidePanelView from '#lib/components/SidePanelView.svelte';
	import {
		isAddShortcut,
		isPlainClick,
		provideSidePanel,
		SidePanel
	} from '#lib/components/side-panel.svelte.ts';
	import { provideWideWindow, WideWindow } from '#lib/components/wide-window.svelte.ts';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { onMount, untrack } from 'svelte';
	import { counterpart } from '#lib/wide.ts';
	import { forgetDraft } from '#lib/audit-draft.ts';
	import { forgetPlaces } from '#lib/tab-memory.ts';
	import { APP_NAME } from '#lib/page-title.ts';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();

	const places = new Places();
	const wide = new WideWindow(() => data.wasWide);
	provideWideWindow(wide);

	/** What the page shown has just done: its action's answer, or a transaction added on another page. */
	const justDone = $derived.by((): Done | null => {
		const answer = page.form as Partial<Done> | null | undefined;
		if (answer?.done) return { done: answer.done, undo: answer.undo };
		return (page.data.justDone as Done | null | undefined) ?? null;
	});
	const banner = new Banner(untrack(() => justDone));
	provideBanner(banner);
	let lastShown: string | null = null;
	$effect(() => {
		// The same answer can come back when the page's figures are refreshed
		if (!justDone || (justDone.undo && justDone.undo === lastShown)) return;
		lastShown = justDone.undo ?? null;
		banner.show(justDone);
	});

	const panel = new SidePanel(banner);
	provideSidePanel(panel);

	/** Tables and lists side by side use the whole window. Other pages are easier to read when they are narrower. */
	const FULL_WIDTH = [
		'/(app)/transactions',
		'/(app)/overview',
		'/(app)/menu/accounts-categories',
		'/(app)/menu/expected',
		'/(app)/menu/audits',
		'/(app)/menu/audits/new'
	];
	const isFullWidth = $derived(FULL_WIDTH.includes(page.route.id ?? ''));

	// The server does this too, once the cookie is there. This is for a browser's first visit, and for
	// a window whose width changes.
	let hasStarted = $state(false);
	onMount(() => (hasStarted = true));
	$effect(() => {
		const place = hasStarted ? counterpart(page.url, wide.isWide) : null;
		// eslint-disable-next-line svelte/no-navigation-without-resolve -- the app is always at the root
		if (place) void goto(place, { replace: true });
	});

	function onkeydown(event: KeyboardEvent) {
		if (!wide.isWide || !isAddShortcut(event)) return;
		event.preventDefault();
		void panel.add();
	}

	function forgetEverything() {
		forgetPlaces();
		forgetDraft();
	}

	// The server puts it on the page to begin with; this applies a change without reloading
	$effect(() => {
		document.documentElement.dataset.theme = data.preferences.theme;
	});
</script>

<svelte:window {onkeydown} />

<header
	class="sticky top-0 z-10 border-b border-stone-200 bg-white pt-[env(safe-area-inset-top)] dark:border-stone-800 dark:bg-stone-900"
>
	<div
		class="mx-auto flex max-w-2xl items-center gap-3 px-4 py-1 sm:px-6 lg:grid lg:max-w-none lg:grid-cols-[1fr_auto_1fr]"
	>
		<div class="hidden lg:block">
			<a
				href={resolve('/(app)/transactions/new')}
				aria-keyshortcuts="Shift+N"
				title="Shift+N"
				onclick={(event) => {
					if (!isPlainClick(event)) return;
					event.preventDefault();
					void panel.add();
				}}
				class="inline-flex min-h-9 items-center gap-1 rounded-lg bg-emerald-800 px-3 text-sm font-medium text-white hover:bg-emerald-900"
			>
				<svg
					viewBox="0 0 24 24"
					class="size-4"
					fill="none"
					stroke="currentColor"
					stroke-width="2.5"
					stroke-linecap="round"
					aria-hidden="true"
				>
					<path d="M12 5v14M5 12h14" />
				</svg>
				Add transaction
			</a>
		</div>
		<a
			href={resolve('/(app)')}
			class="flex min-h-11 items-center font-semibold tracking-tight lg:text-xl"
		>
			{APP_NAME}
		</a>
		<div class="ml-auto flex min-w-0 items-center gap-3">
			<span class="min-w-0 truncate text-sm text-stone-600 dark:text-stone-400">
				{data.user.displayName}
			</span>
			<!-- A plain form, so the browser loads a new page and forgets everything it was showing -->
			<form
				method="POST"
				action={resolve('/(app)/logout')}
				onsubmit={forgetEverything}
				class="shrink-0"
			>
				<button
					class="-mr-2 min-h-11 rounded-lg px-2 text-sm font-medium text-emerald-800 hover:underline dark:text-emerald-400"
				>
					Sign out
				</button>
			</form>
		</div>
	</div>
</header>

<div class="lg:flex">
	<SideMenu {places} version={data.version} preferences={data.preferences} />
	<main
		class={[
			'mx-auto flex max-w-2xl min-w-0 flex-col gap-6 px-4 pt-6 pb-[calc(6rem+env(safe-area-inset-bottom))] sm:px-6 sm:pt-10 lg:mx-0 lg:flex-1 lg:pt-6 lg:pb-10',
			isFullWidth ? 'lg:max-w-none lg:px-4' : 'lg:px-8'
		]}
	>
		{@render children()}
		{#if banner.current}
			<!-- Lets the end of the page scroll clear of the banner -->
			<div class="h-12 shrink-0 lg:hidden"></div>
		{/if}
	</main>
	<SidePanelView />
</div>

<BottomNav {places} />
<BannerView />
