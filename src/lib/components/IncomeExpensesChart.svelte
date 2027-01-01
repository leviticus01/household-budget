<script lang="ts">
	import { barScale, formatTick, heightOn } from '#lib/bar-chart.ts';
	import { formatMonth } from '#lib/domain/dates.ts';
	import { formatCents } from '#lib/domain/money.ts';
	import type { YearSummary } from '#lib/domain/year.ts';

	interface Props {
		year: number;
		monthly: YearSummary['monthly'];
		/** Names the months by their first letter, however wide the window is. */
		isNarrow?: boolean;
	}

	let { year, monthly, isNarrow = false }: Props = $props();

	// Checked together with a palette validator, on both backgrounds and for colour-blind readers, so
	// don't replace one alone. They aren't the pie's colours, which stand for categories.
	const SERIES = [
		{ key: 'actualIncomeCents', name: 'Income', color: 'bg-[#047857] dark:bg-[#0fa37f]' },
		{ key: 'actualExpensesCents', name: 'Expenses', color: 'bg-[#9a5bd6] dark:bg-[#9b7bee]' }
	] as const;

	const scale = $derived(barScale(monthly.flatMap((m) => SERIES.map(({ key }) => m[key]))));
	const zero = $derived(heightOn(scale, 0));
	const isEmpty = $derived(monthly.every((m) => SERIES.every(({ key }) => m[key] === 0)));

	const monthName = (month: number) => formatMonth({ year, month }).split(' ')[0];

	/** The month being pointed at. */
	let active = $state<number | null>(null);
	const shown = $derived(monthly.find((m) => m.month === active));

	function leave(event: PointerEvent) {
		// Lifting a finger also counts as leaving, and the figures should stay after a tap
		if (event.pointerType === 'mouse') active = null;
	}
</script>

<p class="text-sm text-stone-600 dark:text-stone-400">
	{#if isEmpty}
		No income or expenses in {year} yet.
	{:else}
		What came in and went out each month, including money set aside. The same figures are listed
		under Monthly summary.
	{/if}
</p>
<!-- Monthly summary gives the same figures as text -->
<div aria-hidden="true" class="mt-3">
	<div class="flex text-xs text-stone-600 tabular-nums dark:text-stone-400">
		<div class="relative my-2 h-44 w-12 shrink-0">
			{#each scale.ticks as tick (tick)}
				<span
					class="absolute right-1.5 translate-y-1/2 leading-none"
					style:bottom="{heightOn(scale, tick)}%"
				>
					{formatTick(scale, tick)}
				</span>
			{/each}
		</div>
		<div class="min-w-0 flex-1">
			<div class="relative my-2 h-44">
				{#each scale.ticks as tick (tick)}
					<div
						class={[
							'absolute inset-x-0 h-px',
							tick === 0 ? 'bg-stone-400 dark:bg-stone-500' : 'bg-stone-200 dark:bg-stone-800'
						]}
						style:bottom="{heightOn(scale, tick)}%"
					></div>
				{/each}
				<div class="absolute inset-0 flex">
					{#each monthly as m (m.month)}
						<div
							role="presentation"
							data-month={m.month}
							onpointerenter={() => (active = m.month)}
							onpointerleave={leave}
							class={[
								'relative flex flex-1 justify-center gap-0.5 rounded-sm px-px',
								active === m.month && 'bg-stone-500/15'
							]}
						>
							{#each SERIES as { key, color } (key)}
								{const end = $derived(heightOn(scale, m[key]))}
								<div class="relative max-w-5 flex-1">
									<div
										class={[
											color,
											'absolute inset-x-0',
											m[key] < 0 ? 'rounded-b-[3px]' : 'rounded-t-[3px]'
										]}
										style:bottom="{Math.min(zero, end)}%"
										style:height="{Math.abs(end - zero)}%"
									></div>
								</div>
							{/each}
						</div>
					{/each}
				</div>
			</div>
			<div class="flex text-center">
				{#each monthly as m (m.month)}
					<span class="flex-1">
						{monthName(m.month)[0]}<span class={['hidden', !isNarrow && 'sm:inline']}>
							{monthName(m.month).slice(1, 3)}
						</span>
					</span>
				{/each}
			</div>
		</div>
	</div>
	<!-- The key always takes three lines, so choosing a month moves nothing -->
	<div class="mt-3 text-sm tabular-nums">
		<p class="text-stone-600 dark:text-stone-400">
			{shown ? `${monthName(shown.month)} ${year}` : 'Tap a month to see its figures'}
		</p>
		{#each SERIES as { key, name, color } (key)}
			<p class="flex items-center gap-2">
				<span class="size-3 shrink-0 rounded-[3px] {color}"></span>
				{name}
				{#if shown}<span class="ml-auto font-medium">{formatCents(shown[key])}</span>{/if}
			</p>
		{/each}
	</div>
</div>
