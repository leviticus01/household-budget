<script lang="ts">
	import { listIn, toggled } from '#lib/transaction-search.ts';
	import { compactInputClass } from './styles.ts';

	interface Props {
		/** What is being chosen, for screen readers. */
		label: string;
		options: { value: string; label: string }[];
		/** The values chosen, with commas between them. */
		chosen: string;
		onchange: (chosen: string) => void;
	}

	let { label, options, chosen, onchange }: Props = $props();

	/** More than this needs a way to find one. */
	const MANY = 8;

	// Kept here as well, so that ticking a second one doesn't wait for the first to reach the address
	let current = $derived(chosen);
	let sought = $state('');
	const shown = $derived(
		options.filter((option) => option.label.toLowerCase().includes(sought.trim().toLowerCase()))
	);
	const ticked = $derived(listIn(current));
</script>

{#if options.length > MANY}
	<input
		type="search"
		bind:value={sought}
		aria-label="Find in {label}"
		placeholder="Find…"
		autocomplete="off"
		class={compactInputClass}
	/>
{/if}
<div role="group" aria-label={label} class="flex max-h-64 flex-col overflow-y-auto">
	{#each shown as { value, label } (value)}
		<label
			class="flex min-h-8 shrink-0 items-center gap-2 rounded-md px-2 hover:bg-stone-100 dark:hover:bg-stone-800"
		>
			<input
				type="checkbox"
				checked={ticked.includes(value)}
				onchange={() => {
					current = toggled(current, value);
					onchange(current);
				}}
				class="size-4 shrink-0 accent-emerald-700"
			/>
			<span class="min-w-0 wrap-anywhere">{label}</span>
		</label>
	{:else}
		<p class="px-2 py-1 text-stone-600 dark:text-stone-400">Nothing matches.</p>
	{/each}
</div>
{#if ticked.length > 0}
	<button
		type="button"
		onclick={() => {
			current = '';
			onchange('');
		}}
		class="min-h-8 self-start rounded-md px-2 font-medium text-emerald-800 hover:underline dark:text-emerald-400"
	>
		Clear
	</button>
{/if}
