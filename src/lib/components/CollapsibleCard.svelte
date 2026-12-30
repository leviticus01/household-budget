<script lang="ts">
	import type { Snippet } from 'svelte';
	import { cardClass } from './styles.ts';

	interface Props {
		title: string;
		isOpen: boolean;
		children: Snippet;
	}

	let { title, isOpen = $bindable(), children }: Props = $props();
	const id = $props.id();
</script>

<section aria-labelledby={id}>
	<details bind:open={isOpen} class="{cardClass} overflow-hidden">
		<summary
			class="min-h-11 cursor-pointer px-4 py-3 text-lg font-medium hover:bg-stone-100 dark:hover:bg-stone-800"
		>
			<h2 {id} class="inline">{title}</h2>
		</summary>
		<div
			class="divide-y divide-stone-200 border-t border-stone-200 dark:divide-stone-800 dark:border-stone-800"
		>
			{@render children()}
		</div>
	</details>
</section>
