<script lang="ts">
	import { resolve } from '$app/paths';
	import { untrack } from 'svelte';
	import ArrangeHeading from '#lib/components/ArrangeHeading.svelte';
	import ArrangeYear from '#lib/components/ArrangeYear.svelte';
	import CollapsibleCard from '#lib/components/CollapsibleCard.svelte';
	import IncomeExpensesChart from '#lib/components/IncomeExpensesChart.svelte';
	import { subheadingClass } from '#lib/components/styles.ts';
	import YearPicker from '#lib/components/YearPicker.svelte';
	import YearRow from '#lib/components/YearRow.svelte';
	import { formatMonth } from '#lib/domain/dates.ts';
	import { formatCents, sum } from '#lib/domain/money.ts';
	import { countsReimbursable } from '#lib/domain/preferences.ts';
	import { formatPercentage, surplusOf } from '#lib/domain/month.ts';
	import { YEAR_SECTIONS, type YearSection } from '#lib/domain/page-sections.ts';
	import { isReimbursable } from '#lib/domain/transactions.ts';
	import type { YearRow as Row, YearToDate } from '#lib/domain/year.ts';
	import { pageTitle } from '#lib/page-title.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const summary = $derived(data.summary);
	const countReimbursable = $derived(countsReimbursable(data.preferences));
	const expected = $derived(data.expected?.summary);
	const expectedSurplusCents = $derived(
		data.expected?.hasOpen
			? sum(data.expected.summary.monthly.map((m) => surplusOf(m, countReimbursable)))
			: null
	);
	/** Set against the percentages of the year's plan. One of the additional stats, for the current year. */
	const progress = $derived(data.preferences.showExtraStats ? data.progress : null);
	const chosenWhere = $derived(
		data.preferences.showReimbursableSwitch ? ', as chosen under Other on the Month page' : ''
	);
	const hasReimbursable = $derived(summary.uncounted.some((r) => isReimbursable(r.category)));

	// Only where each card starts: from then on it stays as it was left, even when the year changes
	const isOpen = $state(
		untrack(
			() =>
				Object.fromEntries(
					YEAR_SECTIONS.map((section) => [section, data.openSections.includes(section)])
				) as Record<YearSection, boolean>
		)
	);

	/** Accounts for the rest of the surplus to date. */
	function reimbursableNote(cents: number): string {
		if (!countReimbursable || cents === 0) return '';
		const amount = formatCents(Math.abs(cents));
		return cents > 0
			? `, plus ${amount} paid back in Reimbursable`
			: `, minus ${amount} paid out in Reimbursable`;
	}

	const monthName = (month: number) => formatMonth({ year: 2000, month }).split(' ')[0];
</script>

<svelte:head>
	<title>{pageTitle(String(data.year))}</title>
</svelte:head>

{#snippet status(title: string, verb: string, figures: YearToDate, percentUsedBp: number | null)}
	<div class="p-4">
		<h3 class="text-sm text-stone-600 dark:text-stone-400">{title}</h3>
		<p
			class={[
				'text-lg font-semibold',
				figures.status === 'behind'
					? 'text-red-800 dark:text-red-300'
					: 'text-emerald-800 dark:text-emerald-400'
			]}
		>
			{figures.label}
		</p>
		<p class="text-sm text-stone-600 tabular-nums dark:text-stone-400">
			{formatCents(figures.actualCents)}
			{verb}, {formatCents(figures.plannedCents)} planned to date
		</p>
		{#if progress && percentUsedBp !== null}
			<p class="text-sm text-stone-600 tabular-nums dark:text-stone-400">
				{formatPercentage(percentUsedBp / 100)} of the year's plan
			</p>
		{/if}
	</div>
{/snippet}

{#snippet rows(list: Row[], label: string, verb?: string, isIncome = false, expectedList?: Row[])}
	<ul aria-label={label} class="divide-y divide-stone-200 dark:divide-stone-800">
		{#each list as row (row.category.id)}
			<li>
				<YearRow
					name="{row.category.name}{row.category.active ? '' : ' (archived)'}"
					figures={row}
					{verb}
					{isIncome}
					figure={data.preferences.expenseFigure}
					expected={expectedList?.find((r) => r.category.id === row.category.id)}
				/>
			</li>
		{/each}
	</ul>
{/snippet}

{#snippet compared(title: string, actualCents: number, plannedCents: number)}
	<div class="flex flex-wrap justify-between gap-x-3">
		<dt>{title}</dt>
		<dd class="ml-auto">{formatCents(actualCents)} of {formatCents(plannedCents)}</dd>
	</div>
{/snippet}

{#snippet toDate()}
	<CollapsibleCard title="Year to date" bind:isOpen={isOpen.toDate}>
		{#if summary.yearToDate}
			{const surplusCents = $derived(surplusOf(summary.yearToDate, countReimbursable))}
			<div class="p-4">
				<h3 class="text-sm text-stone-600 dark:text-stone-400">Surplus</h3>
				<p
					class={[
						'text-lg font-semibold tabular-nums',
						surplusCents < 0
							? 'text-red-800 dark:text-red-300'
							: 'text-emerald-800 dark:text-emerald-400'
					]}
				>
					{formatCents(surplusCents)}
				</p>
				<p class="text-sm text-stone-600 tabular-nums dark:text-stone-400">
					Income minus spending{reimbursableNote(summary.yearToDate.reimbursableCents)}
				</p>
				{#if expectedSurplusCents !== null}
					<p class="text-sm text-stone-600 tabular-nums dark:text-stone-400">
						Expected at year end: {formatCents(expectedSurplusCents)}
					</p>
				{/if}
			</div>
			{#if progress}
				<div class="p-4">
					<h3 class="text-sm text-stone-600 dark:text-stone-400">Year passed</h3>
					<p class="text-lg font-semibold tabular-nums">{progress.percentage.toFixed(1)}%</p>
					<p class="text-sm text-stone-600 tabular-nums dark:text-stone-400">
						Day {progress.day} of {progress.days}
					</p>
				</div>
			{/if}
			{@render status(
				'Income',
				'received',
				summary.yearToDate.income,
				summary.incomeTotals.percentUsedBp
			)}
			{@render status(
				'Spending',
				'spent',
				summary.yearToDate.expenses,
				summary.expenseTotals.percentUsedBp
			)}
			{#if data.isCurrent}
				<p class="px-4 py-3 text-sm text-stone-600 dark:text-stone-400">
					This month's plan counts a day at a time, so a bill paid on the 1st looks behind at first
					and evens out by the end of the month.
				</p>
			{/if}
		{:else}
			<p class="p-4">{data.year} hasn't started, so there is nothing to compare yet.</p>
		{/if}
	</CollapsibleCard>
{/snippet}

{#snippet chart()}
	{#if data.preferences.showCharts}
		<CollapsibleCard title="Income and expenses" bind:isOpen={isOpen.chart}>
			<div class="p-4">
				<IncomeExpensesChart year={data.year} monthly={summary.monthly} />
			</div>
		</CollapsibleCard>
	{/if}
{/snippet}

{#snippet expenses()}
	<CollapsibleCard title="Expenses" bind:isOpen={isOpen.expenses}>
		{@render rows(summary.expenses, 'Expense categories', 'spent', false, expected?.expenses)}
		<YearRow
			name="Total spending"
			figures={summary.expenseTotals}
			verb="spent"
			figure={data.preferences.expenseFigure}
			expected={expected?.expenseTotals}
		/>
		{#if summary.saving.length > 0}
			<p class="px-4 py-3 text-sm text-stone-600 dark:text-stone-400">
				Total spending includes money set aside, listed under Other.
			</p>
		{/if}
	</CollapsibleCard>
{/snippet}

{#snippet income()}
	<CollapsibleCard title="Income" bind:isOpen={isOpen.income}>
		{@render rows(summary.income, 'Income categories', 'received', true, expected?.income)}
		<YearRow
			name="Total income"
			figures={summary.incomeTotals}
			verb="received"
			isIncome
			expected={expected?.incomeTotals}
		/>
	</CollapsibleCard>
{/snippet}

{#snippet other()}
	{#if summary.saving.length > 0 || summary.uncounted.length > 0}
		<CollapsibleCard title="Other" bind:isOpen={isOpen.other}>
			{#if summary.saving.length > 0}
				<h3 class={subheadingClass}>Set aside: counts in Total spending</h3>
				{@render rows(summary.saving, 'Set aside', 'set aside', false, expected?.saving)}
			{/if}
			{#if summary.uncounted.length > 0}
				<h3 class={subheadingClass}>Not counted in income or spending</h3>
				{@render rows(summary.uncounted, 'Not counted')}
			{/if}
		</CollapsibleCard>
	{/if}
{/snippet}

{#snippet monthly()}
	<CollapsibleCard title="Monthly summary" bind:isOpen={isOpen.monthly}>
		<p class="px-4 py-3 text-sm text-stone-600 dark:text-stone-400">
			Actual of planned. Expenses include money set aside.
			{#if hasReimbursable}
				Surplus {countReimbursable ? 'counts' : 'leaves out'} Reimbursable{chosenWhere}.
			{/if}
		</p>
		<ul class="divide-y divide-stone-200 dark:divide-stone-800">
			{#each summary.monthly as m (m.month)}
				{const surplusCents = $derived(surplusOf(m, countReimbursable))}
				<li class="px-4 py-3">
					<h3 class="font-medium">{monthName(m.month)}</h3>
					<dl class="flex flex-col gap-0.5 text-sm tabular-nums">
						{@render compared('Income', m.actualIncomeCents, m.plannedIncomeCents)}
						{@render compared('Expenses', m.actualExpensesCents, m.plannedExpensesCents)}
						{#if countReimbursable && m.reimbursableCents !== 0}
							<div class="flex flex-wrap justify-between gap-x-3">
								<dt>Reimbursable, {m.reimbursableCents > 0 ? 'paid back' : 'paid out'}</dt>
								<dd class="ml-auto">{formatCents(Math.abs(m.reimbursableCents))}</dd>
							</div>
						{/if}
						<div class="flex flex-wrap justify-between gap-x-3 font-medium">
							<dt>Surplus</dt>
							<dd class={['ml-auto', surplusCents < 0 && 'text-red-800 dark:text-red-300']}>
								{formatCents(surplusCents)}
							</dd>
						</div>
					</dl>
				</li>
			{/each}
		</ul>
	</CollapsibleCard>
{/snippet}

<ArrangeHeading
	title={String(data.year)}
	href={resolve(`/(app)/year?year=${data.year}`)}
	canArrange={data.preferences.showRearrange}
	isArranging={data.isArranging}
	help="Drag a card by its handle. The arrow keys work on a handle too. Only you see this order."
/>

<YearPicker applied={data.year} {...data.picker} />

{#if data.isArranging}
	<ArrangeYear sections={data.sections} year={data.year} />
{:else}
	{const cards = { toDate, chart, expenses, income, other, monthly }}
	{#each data.sections as section (section)}
		{@render cards[section]()}
	{/each}
{/if}
