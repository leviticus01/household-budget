<script lang="ts">
	import { resolve } from '$app/paths';
	import { untrack } from 'svelte';
	import AccountsPanel from '#lib/components/AccountsPanel.svelte';
	import ArrangeHeading from '#lib/components/ArrangeHeading.svelte';
	import ArrangeMonth from '#lib/components/ArrangeMonth.svelte';
	import BudgetRow from '#lib/components/BudgetRow.svelte';
	import MonthPicker from '#lib/components/MonthPicker.svelte';
	import CollapsibleCard from '#lib/components/CollapsibleCard.svelte';
	import SavedSwitch from '#lib/components/SavedSwitch.svelte';
	import RunningTotal from '#lib/components/RunningTotal.svelte';
	import SpendingPie from '#lib/components/SpendingPie.svelte';
	import { subheadingClass } from '#lib/components/styles.ts';
	import { formatIncomeOutlook, formatSpendingOutlook, outlookOf } from '#lib/domain/expected.ts';
	import { formatCents } from '#lib/domain/money.ts';
	import {
		formatDifference,
		formatSpending,
		formatSpendingDetail,
		spendingSlices,
		surplusOf,
		type IncomeRow,
		type MonthRow,
		type SpendingTotals
	} from '#lib/domain/month.ts';
	import { countsReimbursable } from '#lib/domain/preferences.ts';
	import { PAGE_SECTIONS, type PageSection } from '#lib/domain/page-sections.ts';
	import { isReimbursable } from '#lib/domain/transactions.ts';
	import type { Category } from '#lib/domain/types.ts';
	import { pageTitle } from '#lib/page-title.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const summary = $derived(data.summary);
	const preferences = $derived(data.preferences);
	/** How this person wants expenses shown. */
	const figure = $derived(data.preferences.expenseFigure);
	/** What each category's share is worked out from. Null leaves the shares out. */
	const incomeCents = $derived(
		preferences.showExtraStats ? summary.incomeTotals.actualCents : null
	);
	const spending = $derived([...summary.expenses, ...summary.saving]);
	const slices = $derived(spendingSlices(spending));

	/** The row the switch goes under: the last one it affects, as there can be several. */
	const lastReimbursable = $derived(summary.uncounted.findLast((r) => isReimbursable(r.category)));
	// Changes the figure at once, without waiting for the choice to be saved
	let countReimbursable = $state(untrack(() => data.preferences.countReimbursable));
	const isCounted = $derived(countsReimbursable({ ...preferences, countReimbursable }));
	const surplusCents = $derived(surplusOf(summary, isCounted));

	// Only where each card starts: from then on it stays as it was left, even when the month changes
	const isOpen = $state(
		untrack(
			() =>
				Object.fromEntries(
					PAGE_SECTIONS.map((section) => [section, data.openSections.includes(section)])
				) as Record<PageSection, boolean>
		)
	);

	const transactionsOf = (category: Category) =>
		resolve(`/(app)/transactions?month=${data.month}&category=${category.id}`);

	const expected = $derived(data.expected);
	const expectedSurplusCents = $derived(
		expected?.hasOpen ? surplusOf(expected.summary, isCounted) : null
	);
	/** What is still expected in a row, found by its category in the same list. */
	function outlookIn(
		list: 'expenses' | 'income' | 'saving' | 'uncounted',
		row: MonthRow | IncomeRow
	) {
		const rows: (MonthRow | IncomeRow)[] = expected?.summary[list] ?? [];
		return outlookOf(
			row,
			rows.find((r) => r.category.id === row.category.id)
		);
	}
	const spendingOutlook = $derived(
		outlookOf(summary.expenseTotals, expected?.summary.expenseTotals)
	);
	const incomeOutlook = $derived(outlookOf(summary.incomeTotals, expected?.summary.incomeTotals));

	/** Explains a plan that follows income, which changes during the month. */
	function planNote({ percentBp }: MonthRow | IncomeRow): string | undefined {
		if (percentBp === null) return undefined;
		return `Budget is ${percentBp / 100}% of ${data.isFuture ? 'planned income' : 'income'}`;
	}
</script>

<svelte:head>
	<title>{data.isCurrent ? pageTitle() : pageTitle(data.monthName)}</title>
</svelte:head>

{#snippet spendingRow(row: MonthRow, verb: string, list: 'expenses' | 'saving')}
	<BudgetRow
		{incomeCents}
		category={row.category}
		href={transactionsOf(row.category)}
		plannedCents={row.plannedCents}
		actualCents={row.actualCents}
		detail={formatSpendingDetail(row, figure, verb)}
		status={formatSpending(row, figure, verb)}
		isOver={row.remainingCents < 0}
		note={planNote(row)}
		outlook={outlookIn(list, row)}
	/>
{/snippet}

{#snippet totalRow(label: string, totals: SpendingTotals, isGrandTotal = false)}
	<div
		class={[
			'flex flex-wrap items-baseline justify-between gap-x-3',
			isGrandTotal ? 'font-semibold' : 'text-sm text-stone-600 dark:text-stone-400'
		]}
	>
		<dt>{label}</dt>
		<dd class="ml-auto tabular-nums">
			{formatCents(totals.actualCents)} of {formatCents(totals.plannedCents)}
		</dd>
	</div>
{/snippet}

{#snippet outlookLine(text: string)}
	<div class="text-right text-sm text-stone-600 tabular-nums dark:text-stone-400">
		<dt class="sr-only">Still expected</dt>
		<dd>{text}</dd>
	</div>
{/snippet}

{#snippet overview()}
	<CollapsibleCard title="Overview" bind:isOpen={isOpen.overview}>
		<div class="p-4">
			<RunningTotal
				month={data.month}
				monthName={data.monthName}
				start={data.start}
				expected={expected && {
					start: expected.start,
					surplusCents: surplusOf(expected.summary, isCounted),
					hasOpen: expected.hasOpen
				}}
				{surplusCents}
				countReimbursable={isCounted}
				isEditing={data.isEditingStart}
				result={form}
			/>
			<p class="text-sm text-stone-600 dark:text-stone-400">Surplus</p>
			<p
				class={[
					'text-3xl font-semibold tracking-tight tabular-nums',
					surplusCents < 0
						? 'text-red-800 dark:text-red-300'
						: 'text-emerald-800 dark:text-emerald-400'
				]}
			>
				{formatCents(surplusCents)}
			</p>
			{#if expectedSurplusCents !== null}
				<p class="text-sm text-stone-600 tabular-nums dark:text-stone-400">
					Expected at month end: {formatCents(expectedSurplusCents)}
				</p>
			{/if}
			<dl class="mt-3 flex flex-col gap-1 tabular-nums">
				<div class="flex flex-wrap justify-between gap-x-3">
					<dt>Income received</dt>
					<dd class="ml-auto">{formatCents(summary.incomeTotals.actualCents)}</dd>
				</div>
				<div class="flex flex-wrap justify-between gap-x-3">
					<dt>Total spending</dt>
					<dd class="ml-auto">{formatCents(summary.expenseTotals.actualCents)}</dd>
				</div>
				{#if isCounted && summary.reimbursableCents !== 0}
					<div class="flex flex-wrap justify-between gap-x-3">
						<dt>Reimbursable, {summary.reimbursableCents > 0 ? 'paid back' : 'paid out'}</dt>
						<dd class="ml-auto">{formatCents(Math.abs(summary.reimbursableCents))}</dd>
					</div>
				{/if}
			</dl>
			{#if preferences.showCharts && slices.length > 0}
				<div class="mt-4 border-t border-stone-200 pt-4 dark:border-stone-800">
					<SpendingPie
						{slices}
						hasRefunds={spending.some((r) => r.actualCents < 0)}
						hrefOf={transactionsOf}
					/>
				</div>
			{/if}
		</div>
	</CollapsibleCard>
{/snippet}

{#snippet expenses()}
	<CollapsibleCard title="Expenses" bind:isOpen={isOpen.expenses}>
		<ul class="divide-y divide-stone-200 dark:divide-stone-800">
			{#each summary.expenses as row (row.category.id)}
				{@render spendingRow(row, 'spent', 'expenses')}
			{/each}
		</ul>
		<dl class="flex flex-col gap-1 px-4 py-3">
			{#if summary.saving.length > 0}
				{@render totalRow('Expenses above', summary.expenseSubtotals)}
				{@render totalRow('Set aside, under Other', summary.savingSubtotals)}
			{/if}
			{@render totalRow('Total spending', summary.expenseTotals, true)}
			<div
				class={[
					'flex justify-end tabular-nums',
					summary.expenseTotals.remainingCents < 0
						? 'font-semibold text-red-800 dark:text-red-300'
						: 'text-stone-600 dark:text-stone-400'
				]}
			>
				<dt class="sr-only">Compared with the total budget</dt>
				<!-- The line above already says how much was spent -->
				<dd>
					{formatSpending(summary.expenseTotals, figure === 'spent' ? 'left' : figure, 'spent')}
				</dd>
			</div>
			{#if spendingOutlook}
				{@render outlookLine(formatSpendingOutlook(spendingOutlook))}
			{/if}
		</dl>
	</CollapsibleCard>
{/snippet}

{#snippet income()}
	<CollapsibleCard title="Income" bind:isOpen={isOpen.income}>
		<ul class="divide-y divide-stone-200 dark:divide-stone-800">
			{#each summary.income as row (row.category.id)}
				<BudgetRow
					{incomeCents}
					category={row.category}
					href={transactionsOf(row.category)}
					plannedCents={row.plannedCents}
					actualCents={row.actualCents}
					detail="{formatCents(row.actualCents)} of {formatCents(row.plannedCents)} received"
					status={formatDifference(row.differenceCents)}
					outlook={outlookIn('income', row)}
					isIncome
				/>
			{/each}
		</ul>
		<dl class="flex flex-col gap-1 px-4 py-3">
			<div class="flex flex-wrap items-baseline justify-between gap-x-3 font-semibold">
				<dt>Total income</dt>
				<dd class="ml-auto tabular-nums">
					{formatCents(summary.incomeTotals.actualCents)} of {formatCents(
						summary.incomeTotals.plannedCents
					)}
				</dd>
			</div>
			<div class="flex justify-end text-stone-600 tabular-nums dark:text-stone-400">
				<dt class="sr-only">Total compared with plan</dt>
				<dd>{formatDifference(summary.incomeTotals.differenceCents)}</dd>
			</div>
			{#if incomeOutlook}
				{@render outlookLine(formatIncomeOutlook(incomeOutlook))}
			{/if}
		</dl>
	</CollapsibleCard>
{/snippet}

{#snippet other()}
	{#if summary.saving.length > 0 || summary.uncounted.length > 0}
		<CollapsibleCard title="Other" bind:isOpen={isOpen.other}>
			{#if summary.saving.length > 0}
				<h3 id="set-aside" class={subheadingClass}>Set aside: counts in Total spending</h3>
				<ul aria-labelledby="set-aside" class="divide-y divide-stone-200 dark:divide-stone-800">
					{#each summary.saving as row (row.category.id)}
						{@render spendingRow(row, 'set aside', 'saving')}
					{/each}
				</ul>
			{/if}
			{#if summary.uncounted.length > 0}
				<h3 id="not-counted" class={subheadingClass}>Not counted in income or spending</h3>
				<ul aria-labelledby="not-counted" class="divide-y divide-stone-200 dark:divide-stone-800">
					{#each summary.uncounted as row (row.category.id)}
						{const { category, actualCents } = $derived(row)}
						<BudgetRow
							{incomeCents}
							{category}
							href={transactionsOf(category)}
							{actualCents}
							outlook={outlookIn('uncounted', row)}
						>
							{#if preferences.showReimbursableSwitch && category.id === lastReimbursable?.category.id}
								<div class="px-4 pt-1 pb-3">
									<SavedSwitch
										action="?month={data.month}&/countReimbursable"
										name="countReimbursable"
										label="Count Reimbursable"
										help="Money out lowers the surplus, and money back raises it."
										buttonText="Update surplus"
										bind:checked={countReimbursable}
									/>
								</div>
							{/if}
						</BudgetRow>
					{/each}
				</ul>
			{/if}
		</CollapsibleCard>
	{/if}
{/snippet}

{#snippet accounts()}
	<AccountsPanel accounts={data.accounts} bind:isOpen={isOpen.accounts} />
{/snippet}

<ArrangeHeading
	title={data.isCurrent ? 'This month' : data.monthName}
	href={resolve(`/(app)/month?month=${data.month}`)}
	canArrange={preferences.showRearrange}
	isArranging={data.isArranging}
	help="Drag a card by its handle, or open it to drag its categories. The arrow keys work on a handle too. Only you see this order."
/>

<MonthPicker applied={data.month} {...data.picker} />

{#if data.isArranging}
	<ArrangeMonth sections={data.sections} {summary} month={data.month} />
{:else}
	{const cards = { overview, expenses, income, other, accounts }}
	{#each data.sections as section (section)}
		{@render cards[section]()}
	{/each}
{/if}
