<script lang="ts">
	import type { Snippet } from 'svelte';
	import { formatCents } from '#lib/domain/money.ts';
	import { formatPercentage, percentageOf } from '#lib/domain/month.ts';
	import {
		formatIncomeOutlook,
		formatSpendingOutlook,
		type Outlook
	} from '#lib/domain/expected.ts';
	import type { Category } from '#lib/domain/types.ts';
	import ProgressBar from './ProgressBar.svelte';

	interface Props {
		category: Category;
		href: string;
		/** Leave the plan out for a category that never counts, which shows only its amount. */
		plannedCents?: number;
		actualCents: number;
		/** The figures behind it, such as "$50 of $100 spent". */
		detail?: string;
		/** How it compares with the plan, such as "$50 left". */
		status?: string;
		/** Marks the row as over budget. */
		isOver?: boolean;
		/** Where the plan comes from, such as "10% of income". */
		note?: string;
		/** The month's counted income, to show the category's share of it. Null shows none. */
		incomeCents: number | null;
		/** What is still expected this month, if anything. */
		outlook?: Outlook;
		isIncome?: boolean;
		/** Shown below the row, outside its link. */
		children?: Snippet;
	}

	let {
		category,
		href,
		plannedCents,
		actualCents,
		detail,
		status,
		isOver = false,
		note,
		incomeCents,
		outlook,
		isIncome = false,
		children
	}: Props = $props();

	// Before any income arrives there is nothing to compare with, so nothing is shown
	const share = $derived(incomeCents === null ? null : percentageOf(actualCents, incomeCents));
</script>

<li>
	<!-- eslint-disable svelte/no-navigation-without-resolve -- the page resolves it -->
	<a {href} class="block px-4 py-3 hover:bg-stone-100 dark:hover:bg-stone-800">
		<span class="flex items-baseline justify-between gap-3">
			<span class="min-w-0 font-medium wrap-anywhere">
				{category.name}{category.active ? '' : ' (archived)'}
			</span>
			<span
				class={[
					'shrink-0 tabular-nums',
					isOver ? 'font-semibold text-red-800 dark:text-red-300' : 'font-medium'
				]}
			>
				{status ?? formatCents(actualCents)}
			</span>
		</span>
		{#if plannedCents !== undefined}
			<ProgressBar {actualCents} {plannedCents} {isOver} {outlook} {isIncome} />
		{/if}
		<span
			class="flex flex-wrap justify-between gap-x-3 text-sm text-stone-600 tabular-nums dark:text-stone-400"
		>
			{#if plannedCents !== undefined}
				<span>{detail}</span>
			{/if}
			{#if share !== null}
				<span class="ml-auto">{formatPercentage(share)} of income</span>
			{/if}
		</span>
		{#if outlook}
			<span class="block text-sm text-stone-600 tabular-nums dark:text-stone-400">
				{#if plannedCents === undefined}
					{formatCents(outlook.expectedCents)} expected
				{:else}
					{isIncome ? formatIncomeOutlook(outlook) : formatSpendingOutlook(outlook)}
				{/if}
			</span>
		{/if}
		{#if note}
			<span class="block text-sm text-stone-600 dark:text-stone-400">{note}</span>
		{/if}
	</a>
	{@render children?.()}
</li>
