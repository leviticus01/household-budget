<script lang="ts">
	import { formatCents } from '#lib/domain/money.ts';
	import { formatPercentage, type SpendingSlice } from '#lib/domain/month.ts';
	import type { Category } from '#lib/domain/types.ts';
	import { slicePath } from '#lib/pie.ts';

	interface Props {
		slices: SpendingSlice[];
		/** Whether a category had more money back than spent, which a pie can't show. */
		hasRefunds: boolean;
		hrefOf: (category: Category) => string;
		/** Keeps the list under the pie, however wide the window is. */
		isNarrow?: boolean;
	}

	let { slices, hasRefunds, hrefOf, isNarrow = false }: Props = $props();

	// In this order, neighbours stay distinct for colour-blind readers on both backgrounds. Checked
	// with a palette validator, so don't reorder or replace them one at a time.
	const COLORS = [
		'fill-[#257de0] dark:fill-[#338ced]',
		'fill-[#f47230] dark:fill-[#e76624]',
		'fill-[#00b894] dark:fill-[#00a888]',
		'fill-[#f2a600] dark:fill-[#d28e05]',
		'fill-[#ee7fac] dark:fill-[#e24d8b]',
		'fill-[#008a17] dark:fill-[#0aac23]'
	];
	const REST_COLOR = 'fill-stone-600 dark:fill-stone-300';

	const drawn = $derived.by(() => {
		let from = 0;
		return slices.map((slice, i) => {
			const to = from + slice.percentage;
			const path = slicePath(from, to);
			from = to;
			return {
				...slice,
				key: slice.category?.id ?? 'rest',
				name: slice.category?.name ?? 'Everything else',
				color: slice.category ? COLORS[i] : REST_COLOR,
				path
			};
		});
	});

	/** The slice being pointed at, here or in the list. */
	let active = $state<number | string | null>(null);
</script>

<h3 id="spending-pie" class="font-medium">Where the spending went</h3>
<div class={['mt-3 flex flex-col items-center gap-4', !isNarrow && 'sm:flex-row sm:gap-6']}>
	<!-- The list beside it gives the same names, amounts and shares as text -->
	<svg viewBox="-1.02 -1.02 2.04 2.04" class="size-44 shrink-0" aria-hidden="true">
		{#each drawn as { key, name, actualCents, percentage, color, path } (key)}
			<path
				d={path}
				class={[
					color,
					'stroke-white transition-opacity dark:stroke-stone-900',
					active !== null && active !== key && 'opacity-40'
				]}
				stroke-width={drawn.length > 1 ? 0.025 : 0}
				stroke-linejoin="round"
				role="presentation"
				onpointerenter={() => (active = key)}
				onpointerleave={() => (active = null)}
			>
				<title>{name}: {formatCents(actualCents)}, {formatPercentage(percentage)}</title>
			</path>
		{/each}
	</svg>
	<ul aria-labelledby="spending-pie" class="w-full min-w-0 flex-1 tabular-nums">
		{#each drawn as { key, category, name, actualCents, percentage, color } (key)}
			<li
				onpointerenter={() => (active = key)}
				onpointerleave={() => (active = null)}
				class={['rounded-lg', active === key && 'bg-stone-100 dark:bg-stone-800']}
			>
				<svelte:element
					this={category ? 'a' : 'div'}
					href={category ? hrefOf(category) : undefined}
					class="flex min-h-9 items-center gap-2 px-1"
				>
					<svg viewBox="0 0 12 12" class="size-3 shrink-0" aria-hidden="true">
						<rect width="12" height="12" rx="3" class={color} />
					</svg>
					<span class="min-w-0 flex-1 wrap-anywhere">{name}</span>
					<span>{formatCents(actualCents)}</span>
					<span class="w-10 text-right text-stone-600 dark:text-stone-400">
						{formatPercentage(percentage)}
					</span>
				</svelte:element>
			</li>
		{/each}
	</ul>
</div>
<p class="mt-2 text-sm text-stone-600 dark:text-stone-400">
	Percentages are of total spending, including money set aside.
	{#if hasRefunds}
		Categories with more money back than spent are left out.
	{/if}
</p>
