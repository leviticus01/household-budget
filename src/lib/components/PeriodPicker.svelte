<script lang="ts">
	import { afterNavigate } from '$app/navigation';
	import type { Snippet } from 'svelte';
	import StepLink from './StepLink.svelte';
	import { inputClass, secondaryButtonClass } from './styles.ts';

	interface Props {
		/** What is being chosen. Also its name in the address. */
		unit: 'month' | 'year';
		/** The address of the page, without the period. */
		path: string;
		/** The period being shown, as it appears in the address. */
		applied: string;
		/** Null at the ends of the calendar. */
		previous: string | null;
		next: string | null;
		/** The `<option>`s. */
		children: Snippet;
	}

	let { unit, path, applied, previous, next, children }: Props = $props();

	let form: HTMLFormElement;

	// Starts undefined to keep a choice made before Svelte starts; see TransactionForm
	let chosen = $state<string>();

	afterNavigate(({ type }) => {
		if (chosen === applied) return;
		if (type === 'enter') form.requestSubmit();
		else chosen = applied;
	});
</script>

<form
	bind:this={form}
	action={path}
	data-sveltekit-reset="false"
	aria-label="Choose a {unit}"
	class="flex gap-2"
>
	{#if previous}
		<StepLink href="{path}?{unit}={previous}" label="Previous {unit}" direction="back" />
	{/if}
	<select
		name={unit}
		aria-label={unit === 'month' ? 'Month' : 'Year'}
		bind:value={chosen}
		defaultValue={applied}
		onchange={() => form.requestSubmit()}
		class="{inputClass} flex-1"
	>
		{@render children()}
	</select>
	<noscript><button class={secondaryButtonClass}>Go</button></noscript>
	{#if next}
		<StepLink href="{path}?{unit}={next}" label="Next {unit}" direction="forward" />
	{/if}
</form>
