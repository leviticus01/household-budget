<script lang="ts">
	import type { Snippet } from 'svelte';
	import { cardClass } from './styles.ts';

	interface Props {
		title: string;
		/** `SettingsRow`s. */
		children: Snippet;
	}

	let { title, children }: Props = $props();
	const id = $props.id();
</script>

<section aria-labelledby={id}>
	<h2 {id} class="mb-2 text-lg font-medium">{title}</h2>
	<ul class="{cardClass} divide-y divide-stone-200 overflow-hidden dark:divide-stone-800">
		{@render children()}
	</ul>
</section>
