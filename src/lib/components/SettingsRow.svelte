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
		/** What the last save or removal here did. */
		notice?: { message?: string; problem?: string } | null;
		/** Shown while the row is open. */
		children: Snippet;
	}

	let { id, name, value, details = [], href, isOpen, notice, children }: Props = $props();
</script>

<li {id}>
	<!-- eslint-disable svelte/no-navigation-without-resolve -- the page resolves it -->
	<a
		{href}
		data-sveltekit-reset="false"
		aria-expanded={isOpen}
		class={[
			'block min-h-11 px-4 py-3 hover:bg-stone-100 lg:min-h-0 lg:px-3 lg:py-1.5 lg:text-sm dark:hover:bg-stone-800',
			// On desktop the details go at the right, unless an amount is there
			!value && 'lg:flex lg:flex-wrap lg:items-baseline lg:justify-between lg:gap-x-3'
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
		<div class="px-4 pb-3 lg:px-3"><Notice result={notice} /></div>
	{/if}
	{#if isOpen}
		<div class="flex flex-col gap-4 border-t border-stone-200 p-4 lg:p-3 dark:border-stone-800">
			{@render children()}
		</div>
	{/if}
</li>
