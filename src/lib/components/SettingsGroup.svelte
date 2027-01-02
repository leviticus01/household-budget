<script lang="ts">
	import type { Snippet } from 'svelte';
	import { cardClass } from './styles.ts';

	interface Props {
		title: string;
		/** Whether it is in a section with its own heading. */
		isNested?: boolean;
		/** `SettingsRow`s. */
		children: Snippet;
	}

	let { title, isNested = false, children }: Props = $props();
	const id = $props.id();
</script>

<section aria-labelledby={id}>
	<svelte:element
		this={isNested ? 'h3' : 'h2'}
		{id}
		class="mb-2 text-lg font-medium lg:mb-1 lg:text-sm lg:font-semibold lg:text-stone-600 dark:lg:text-stone-400"
	>
		{title}
	</svelte:element>
	<ul class="{cardClass} divide-y divide-stone-200 overflow-hidden dark:divide-stone-800">
		{@render children()}
	</ul>
</section>
