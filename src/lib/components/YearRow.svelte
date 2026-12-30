<script lang="ts">
	import { formatMonth } from '#lib/domain/dates.ts';
	import { formatCents, sum } from '#lib/domain/money.ts';
	import {
		formatDifference,
		formatPercentage,
		formatRemaining,
		formatSpending,
		formatSpendingDetail
	} from '#lib/domain/month.ts';
	import type { ExpenseFigure } from '#lib/domain/preferences.ts';
	import type { YearFigures } from '#lib/domain/year.ts';
	import { formatIncomeOutlook, formatSpendingOutlook, outlookOf } from '#lib/domain/expected.ts';
	import ProgressBar from './ProgressBar.svelte';

	interface Props {
		name: string;
		figures: YearFigures;
		/** What happened to the money: "spent", "set aside" or "received". Leave it out for a category that never
		 * counts, which has no budget. */
		verb?: string;
		/** Compares with the plan as income, where more is better. */
		isIncome?: boolean;
		/** The main figure to show for an expense. */
		figure?: ExpenseFigure;
		/** The same figures with everything still expected this year, while that is shown. */
		expected?: YearFigures;
	}

	let { name, figures, verb, isIncome = false, figure = 'left', expected }: Props = $props();

	const totals = $derived({
		plannedCents: figures.annualBudgetCents,
		actualCents: figures.spentToDateCents,
		remainingCents: figures.annualRemainingCents
	});
	const outlook = $derived(
		outlookOf(
			{ actualCents: figures.spentToDateCents },
			expected && {
				actualCents: sum(expected.months.map((m) => m.actualCents)),
				plannedCents: expected.annualBudgetCents
			}
		)
	);
	const isOver = $derived(verb !== undefined && !isIncome && figures.annualRemainingCents < 0);
	/** Whether transactions dated after today make the months add up to something else. */
	const hasUpcoming = $derived(
		sum(figures.months.map((m) => m.actualCents)) !== figures.spentToDateCents
	);

	const compare = (remainingCents: number) =>
		isIncome ? formatDifference(0 - remainingCents) : formatRemaining(remainingCents);

	/** Shorter for income, whose column heading already says "plan", to fit a narrow phone. */
	function compareInTable(remainingCents: number): string {
		if (!isIncome || remainingCents === 0) return compare(remainingCents);
		return `${formatCents(Math.abs(remainingCents))} ${remainingCents < 0 ? 'above' : 'below'}`;
	}

	const monthName = (index: number) =>
		formatMonth({ year: 2000, month: index + 1 })
			.split(' ')[0]
			.slice(0, 3);

	const overClass = 'font-semibold text-red-800 dark:text-red-300';
	const mutedClass = 'text-stone-600 dark:text-stone-400';
</script>

<details class="group">
	<summary
		class="block cursor-pointer list-none px-4 py-3 hover:bg-stone-100 dark:hover:bg-stone-800 [&::-webkit-details-marker]:hidden"
	>
		<span class="flex items-baseline justify-between gap-3">
			<span class="min-w-0 font-medium wrap-anywhere">
				<svg
					viewBox="0 0 24 24"
					class="-ml-1 inline size-4 transition-transform group-open:rotate-90"
					fill="none"
					stroke="currentColor"
					stroke-width="2.5"
					stroke-linecap="round"
					stroke-linejoin="round"
					aria-hidden="true"
				>
					<path d="M9 5l7 7-7 7" />
				</svg>
				{name}
			</span>
			<span class={['shrink-0 tabular-nums', isOver ? overClass : 'font-medium']}>
				{#if verb === undefined}
					{formatCents(figures.spentToDateCents)}
				{:else if figures.percentUsedBp === null && (isIncome || figure !== 'spent')}
					No budget
				{:else}
					{isIncome
						? `${formatPercentage((figures.percentUsedBp ?? 0) / 100)} received`
						: formatSpending(totals, figure, verb)}
				{/if}
			</span>
		</span>
		{#if verb !== undefined}
			<ProgressBar
				actualCents={figures.spentToDateCents}
				plannedCents={figures.annualBudgetCents}
				{isOver}
				{outlook}
				{isIncome}
			/>
			<span class="flex flex-wrap justify-between gap-x-3 text-sm tabular-nums {mutedClass}">
				<span>{formatSpendingDetail(totals, isIncome ? 'left' : figure, verb)}</span>
				{#if !isIncome && figure !== 'used' && figures.percentUsedBp !== null}
					<span class="ml-auto">{formatPercentage(figures.percentUsedBp / 100)} used</span>
				{/if}
			</span>
			{#if outlook}
				<span class="block text-sm tabular-nums {mutedClass}">
					{isIncome ? formatIncomeOutlook(outlook) : formatSpendingOutlook(outlook)}
				</span>
			{/if}
		{/if}
	</summary>
	<div class="px-4 pb-4 text-sm tabular-nums">
		<dl class="flex flex-col gap-1 border-t border-stone-200 py-3 dark:border-stone-800">
			{#if verb !== undefined}
				<div class="flex flex-wrap justify-between gap-x-3">
					<dt>{isIncome ? 'Annual difference' : 'Annual remaining'}</dt>
					<dd class={['ml-auto', isOver && overClass]}>
						{compare(figures.annualRemainingCents)}
					</dd>
				</div>
			{/if}
			<div class="flex flex-wrap justify-between gap-x-3">
				<dt>Average per month</dt>
				<dd class="ml-auto">
					{figures.averagePerElapsedMonthCents === null
						? 'Not started'
						: formatCents(figures.averagePerElapsedMonthCents)}
				</dd>
			</div>
		</dl>
		<table class="w-full">
			<caption class="sr-only">{name} by month</caption>
			<thead>
				<tr class="border-y border-stone-200 dark:border-stone-800 {mutedClass}">
					<th scope="col" class="py-1.5 text-left font-medium">Month</th>
					<th scope="col" class="py-1.5 pl-2 text-right font-medium first-letter:uppercase">
						{verb ?? 'amount'}
					</th>
					{#if verb !== undefined}
						<th scope="col" class="py-1.5 pl-2 text-right font-medium">
							{isIncome ? 'Against plan' : 'Remaining'}
						</th>
					{/if}
				</tr>
			</thead>
			<tbody>
				{#each figures.months as { actualCents, remainingCents }, i (i)}
					<tr>
						<th scope="row" class="py-1 text-left font-normal">{monthName(i)}</th>
						<td class="py-1 pl-2 text-right">{formatCents(actualCents)}</td>
						{#if verb !== undefined}
							<td class={['py-1 pl-2 text-right', !isIncome && remainingCents < 0 && overClass]}>
								{compareInTable(remainingCents)}
							</td>
						{/if}
					</tr>
				{/each}
			</tbody>
		</table>
		{#if hasUpcoming}
			<p class="mt-2 {mutedClass}">
				The months include transactions dated after today. The other figures don't yet.
			</p>
		{/if}
	</div>
</details>
