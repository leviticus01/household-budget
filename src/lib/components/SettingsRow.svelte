<script lang="ts">
	import type { Snippet } from 'svelte';
	import Notice from './Notice.svelte';

	interface Props {
		/** Identifies the row on the page, so it can be scrolled to. */
		id: string;
		name: string;
		/** Shown at the right, such as an amount. */
		value?: string;
		/** Smaller lines below the name. */
		details?: string[];
		/** Opens the row, or closes it when it is open. */
		href: string;
		isOpen: boolean;
		/** Lower, with its details on the same line while they fit. */
		isCompact?: boolean;
		/** What the last save or removal here did. */
		notice?: { message?: string; problem?: string } | null;
		/** Shown while the row is open. */
		children: Snippet;
	}

	let {
		id,
		name,
		value,
		details = [],
		href,
		isOpen,
		isCompact = false,
		notice,
		children
	}: Props = $props();
</script>

<li {id}>
	<!-- eslint-disable svelte/no-navigation-without-resolve -- the page resolves it -->
	<a
		{href}
		data-sveltekit-reset="false"
		aria-expanded={isOpen}
		class={[
			'hover:bg-stone-100 dark:hover:bg-stone-800',
			isCompact
				? 'flex flex-wrap items-baseline justify-between gap-x-3 px-3 py-1.5 text-sm'
				: 'block min-h-11 px-4 py-3'
		]}
	>
		<span class="flex flex-wrap items-baseline justify-between gap-x-3">
			<span class="min-w-0 font-medium wrap-anywhere">{name}</span>
			{#if value}<span class="ml-auto tabular-nums">{value}</span>{/if}
		</span>
		{#each details as detail (detail)}
			<span class="block text-sm wrap-anywhere text-stone-600 dark:text-stone-400">{detail}</span>
		{/each}
	</a>
	{#if notice?.message || notice?.problem}
		<div class="px-4 pb-3"><Notice result={notice} /></div>
	{/if}
	{#if isOpen}
		<div class="flex flex-col gap-4 border-t border-stone-200 p-4 dark:border-stone-800">
			{@render children()}
		</div>
	{/if}
</li>
