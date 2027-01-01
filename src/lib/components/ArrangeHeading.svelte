<script lang="ts">
	import type { Snippet } from 'svelte';
	import { alertClass, secondaryButtonClass } from './styles.ts';

	interface Props {
		title: string;
		/** The page's own address, with the period being shown. */
		href: string;
		/** Whether to offer rearranging at all. */
		canArrange: boolean;
		isArranging: boolean;
		/** How to do it, shown while rearranging. */
		help: string;
		/** Beside the title, on desktop. */
		children?: Snippet;
	}

	let { title, href, canArrange, isArranging, help, children }: Props = $props();
</script>

<div
	class={[
		'flex items-center justify-between gap-3',
		// Keeps Done within reach however far down the page goes
		isArranging && 'sticky top-13 z-10 -mx-4 bg-stone-50 px-4 py-2 dark:bg-stone-950'
	]}
>
	<h1 class="min-w-0 text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h1>
	{@render children?.()}
	{#if canArrange}
		<!-- eslint-disable svelte/no-navigation-without-resolve -- the page resolves it -->
		<a
			href="{href}{isArranging ? '' : '&arrange=1'}"
			data-sveltekit-reset="false"
			class="{secondaryButtonClass} shrink-0 text-sm"
		>
			{isArranging ? 'Done' : 'Rearrange'}
		</a>
	{/if}
</div>

{#if isArranging}
	<p class="text-stone-600 dark:text-stone-400">{help}</p>
	<noscript><p class={alertClass}>Rearranging needs JavaScript.</p></noscript>
{/if}
