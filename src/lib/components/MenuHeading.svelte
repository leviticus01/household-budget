<script lang="ts">
	import { resolve } from '$app/paths';
	import type { Snippet } from 'svelte';

	interface Props {
		title: string;
		/** Beside the title on desktop, such as a button. */
		children?: Snippet;
	}

	let { title, children }: Props = $props();
</script>

<!-- From 1024 px the menu is always beside the page, so there is nothing to go back to -->
<div>
	<a
		href={resolve('/(app)/menu')}
		class="-ml-1 inline-flex min-h-11 items-center gap-1 rounded-lg pr-2 font-medium text-emerald-800 hover:underline lg:hidden dark:text-emerald-400"
	>
		<svg
			viewBox="0 0 24 24"
			class="size-5"
			fill="none"
			stroke="currentColor"
			stroke-width="2"
			stroke-linecap="round"
			stroke-linejoin="round"
			aria-hidden="true"
		>
			<path d="M15 5l-7 7 7 7" />
		</svg>
		Menu
	</a>
	<div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
		<h1 class="text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h1>
		{@render children?.()}
	</div>
</div>
