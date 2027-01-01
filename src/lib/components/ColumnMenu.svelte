<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { Sort } from '#lib/transaction-search.ts';

	interface Props {
		label: string;
		/** The two orders this column offers, in words, the usual one first. */
		sorts: { sort: Sort; label: string }[];
		/** The order in use, which may belong to another column. */
		sort: string;
		isFiltered: boolean;
		isOpen: boolean;
		/** Opens to the left, for columns near the right edge. */
		isLast?: boolean;
		/** Its heading is over numbers, which line up on the right. */
		isRight?: boolean;
		onsort: (sort: Sort) => void;
		filters: Snippet;
	}

	let {
		label,
		sorts,
		sort,
		isFiltered,
		isOpen = $bindable(),
		isLast = false,
		isRight = false,
		onsort,
		filters
	}: Props = $props();

	const id = $props.id();
	let root: HTMLElement;
	let button: HTMLButtonElement;

	const sorted = $derived(sorts.findIndex((choice) => choice.sort === sort));

	function onkeydown(event: KeyboardEvent) {
		if (event.key !== 'Escape' || !isOpen) return;
		// Otherwise the side panel would close too
		event.preventDefault();
		isOpen = false;
		button.focus();
	}
</script>

<svelte:window
	onpointerdown={(event: PointerEvent) => {
		if (isOpen && !root.contains(event.target as Node)) isOpen = false;
	}}
/>

<div
	bind:this={root}
	role="presentation"
	{onkeydown}
	onfocusout={(event) => {
		// Null means the window lost focus, or something that can't have it was clicked
		if (event.relatedTarget && !root.contains(event.relatedTarget as Node)) isOpen = false;
	}}
	class="relative"
>
	<button
		bind:this={button}
		type="button"
		aria-expanded={isOpen}
		aria-controls={isOpen ? id : undefined}
		aria-label="{label}: sort and filter{isFiltered ? ', filtered' : ''}"
		onclick={() => (isOpen = !isOpen)}
		class={[
			'flex min-h-9 w-full min-w-0 items-center gap-0.5 rounded-md px-1.5 text-left font-semibold hover:bg-stone-200 dark:hover:bg-stone-700',
			isRight && 'justify-end',
			(isFiltered || sorted >= 0) && 'text-emerald-800 dark:text-emerald-400'
		]}
	>
		<span class="truncate">{label}</span>
		{#if isFiltered}
			<svg viewBox="0 0 24 24" class="size-3 shrink-0" fill="currentColor" aria-hidden="true">
				<path d="M3 4h18l-7 9v7l-4-2v-5z" />
			</svg>
		{/if}
		<svg
			viewBox="0 0 24 24"
			class={['size-3 shrink-0', sorted < 0 && 'opacity-60']}
			fill="none"
			stroke="currentColor"
			stroke-width="3"
			stroke-linecap="round"
			stroke-linejoin="round"
			aria-hidden="true"
		>
			<path d={['M12 4v16M6 14l6 6 6-6', 'M12 20V4M6 10l6-6 6 6'][sorted] ?? 'M6 9l6 6 6-6'} />
		</svg>
	</button>
	{#if isOpen}
		<div
			{id}
			role="group"
			aria-label="Sort and filter by {label}"
			class={[
				'absolute top-full z-10 mt-1 flex max-h-[70dvh] w-64 flex-col gap-3 overflow-y-auto rounded-xl border border-stone-300 bg-white p-3 text-sm font-normal text-stone-900 shadow-lg dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100',
				isLast ? 'right-0' : 'left-0'
			]}
		>
			<div class="flex flex-col">
				{#each sorts as choice, i (choice.sort)}
					<button
						type="button"
						aria-pressed={i === sorted}
						onclick={() => onsort(choice.sort)}
						class="flex min-h-8 items-center justify-between gap-2 rounded-md px-2 text-left hover:bg-stone-100 aria-pressed:font-semibold aria-pressed:text-emerald-800 dark:hover:bg-stone-800 dark:aria-pressed:text-emerald-400"
					>
						{choice.label}
						{#if i === sorted}
							<svg
								viewBox="0 0 24 24"
								class="size-4"
								fill="none"
								stroke="currentColor"
								stroke-width="2.5"
								stroke-linecap="round"
								stroke-linejoin="round"
								aria-hidden="true"
							>
								<path d="M5 13l4 4L19 7" />
							</svg>
						{/if}
					</button>
				{/each}
			</div>
			<div class="flex flex-col gap-3 border-t border-stone-200 pt-3 dark:border-stone-700">
				{@render filters()}
			</div>
		</div>
	{/if}
</div>
