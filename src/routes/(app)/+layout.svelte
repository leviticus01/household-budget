<script lang="ts">
	import { resolve } from '$app/paths';
	import BottomNav from '#lib/components/BottomNav.svelte';
	import { forgetDraft } from '#lib/audit-draft.ts';
	import { forgetPlaces } from '#lib/tab-memory.ts';
	import { APP_NAME } from '#lib/page-title.ts';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();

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
	<div class="mx-auto flex max-w-2xl items-center gap-3 px-4 py-1 sm:px-6">
		<a href={resolve('/(app)')} class="flex min-h-11 items-center font-semibold tracking-tight">
			{APP_NAME}
		</a>
		<span class="ml-auto min-w-0 truncate text-sm text-stone-600 dark:text-stone-400">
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
</header>

<main
	class="mx-auto flex max-w-2xl flex-col gap-6 px-4 pt-6 pb-[calc(6rem+env(safe-area-inset-bottom))] sm:px-6 sm:pt-10"
>
	{@render children()}
</main>

<BottomNav />
