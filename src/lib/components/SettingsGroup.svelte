<script lang="ts">
	import type { Snippet } from 'svelte';
	import { cardClass } from './styles.ts';

	interface Props {
		title: string;
		/** On desktop, in a section with its own heading. */
		isCompact?: boolean;
		/** `SettingsRow`s. */
		children: Snippet;
	}

	let { title, isCompact = false, children }: Props = $props();
	const id = $props.id();
</script>

<section aria-labelledby={id}>
	<svelte:element
		this={isCompact ? 'h3' : 'h2'}
		{id}
		class={isCompact
			? 'mb-1 text-sm font-semibold text-stone-600 dark:text-stone-400'
			: 'mb-2 text-lg font-medium'}
	>
		{title}
	</svelte:element>
	<ul class="{cardClass} divide-y divide-stone-200 overflow-hidden dark:divide-stone-800">
		{@render children()}
	</ul>
</section>
