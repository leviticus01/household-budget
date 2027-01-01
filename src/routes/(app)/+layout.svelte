<script lang="ts">
	import { resolve } from '$app/paths';
	import BottomNav from '#lib/components/BottomNav.svelte';
	import SideMenu from '#lib/components/SideMenu.svelte';
	import { Places } from '#lib/components/tab-places.svelte.ts';
	import { forgetDraft } from '#lib/audit-draft.ts';
	import { forgetPlaces } from '#lib/tab-memory.ts';
	import { APP_NAME } from '#lib/page-title.ts';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();

	const places = new Places();

	function forgetEverything() {
		forgetPlaces();
		forgetDraft();
	}

	// The server puts it on the page to begin with; this applies a change without reloading
	$effect(() => {
		document.documentElement.dataset.theme = data.preferences.theme;
	});
</script>

<header
	class="sticky top-0 z-10 border-b border-stone-200 bg-white pt-[env(safe-area-inset-top)] dark:border-stone-800 dark:bg-stone-900"
>
	<div
		class="mx-auto flex max-w-2xl items-center gap-3 px-4 py-1 sm:px-6 lg:grid lg:max-w-none lg:grid-cols-[1fr_auto_1fr]"
	>
		<div class="hidden lg:block">
			<a
				href={resolve('/(app)/transactions/new')}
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
	<SideMenu {places} version={data.version} />
	<main
		class="mx-auto flex max-w-2xl min-w-0 flex-col gap-6 px-4 pt-6 pb-[calc(6rem+env(safe-area-inset-bottom))] sm:px-6 sm:pt-10 lg:mx-0 lg:flex-1 lg:px-8 lg:pt-6 lg:pb-10"
	>
		{@render children()}
	</main>
</div>

<BottomNav {places} />
