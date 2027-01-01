<script lang="ts">
	import { resolve } from '$app/paths';
	import { untrack } from 'svelte';
	import ArrangeCategories from '#lib/components/ArrangeCategories.svelte';
	import ArrangeHeading from '#lib/components/ArrangeHeading.svelte';
	import IncomeExpensesChart from '#lib/components/IncomeExpensesChart.svelte';
	import MonthPicker from '#lib/components/MonthPicker.svelte';
	import OverviewTable from '#lib/components/OverviewTable.svelte';
	import RunningTotal from '#lib/components/RunningTotal.svelte';
	import SavedSwitch from '#lib/components/SavedSwitch.svelte';
	import SpendingPie from '#lib/components/SpendingPie.svelte';
	import { cardClass } from '#lib/components/styles.ts';
	import { formatMonth, monthText } from '#lib/domain/dates.ts';
	import { formatCents, sum } from '#lib/domain/money.ts';
	import { formatPercentage, spendingSlices, surplusOf } from '#lib/domain/month.ts';
	import { countsReimbursable } from '#lib/domain/preferences.ts';
	import { isReimbursable } from '#lib/domain/transactions.ts';
	import type { Category } from '#lib/domain/types.ts';
	import type { YearToDate } from '#lib/domain/year.ts';
	import { pageTitle } from '#lib/page-title.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const PAGE = resolve('/(app)/overview');

	const summary = $derived(data.summary);
	const yearSummary = $derived(data.yearSummary);
	const preferences = $derived(data.preferences);

	// Changes the figures at once, without waiting for the choice to be saved
	let countReimbursable = $state(untrack(() => data.preferences.countReimbursable));
	const isCounted = $derived(countsReimbursable({ ...preferences, countReimbursable }));
	const surplusCents = $derived(surplusOf(summary, isCounted));
	const expectedSurplusCents = $derived(
		data.expected?.hasOpen ? surplusOf(data.expected.summary, isCounted) : null
	);
	const expectedYearCents = $derived(
		data.expectedYear?.hasOpen
			? sum(data.expectedYear.summary.monthly.map((m) => surplusOf(m, isCounted)))
			: null
	);
	/** One of the additional stats, for the current year. */
	const progress = $derived(preferences.showExtraStats ? data.progress : null);

	const spending = $derived([...summary.expenses, ...summary.saving]);
	const slices = $derived(spendingSlices(spending));
	const showsReimbursable = $derived(
		isCounted && yearSummary.monthly.some((m) => m.reimbursableCents !== 0)
	);
	const transactionsOf = (category: Category) =>
		resolve(`/(app)/transactions?view=search&month=${data.month}&category=${category.id}`);

	const lists = $derived(
		[
			{ title: 'Expenses', rows: summary.expenses },
			{ title: 'Set aside', rows: summary.saving },
			{ title: 'Income', rows: summary.income },
			{ title: 'Not counted', rows: summary.uncounted }
		].filter(({ rows }) => rows.length > 0)
	);

	const mutedClass = 'text-stone-600 dark:text-stone-400';
	const colorOf = (cents: number) =>
		cents < 0 ? 'text-red-800 dark:text-red-300' : 'text-emerald-800 dark:text-emerald-400';
	const numberClass = 'px-2 py-1.5 text-right';
</script>

<svelte:head>
	<title>{pageTitle('Overview')}</title>
</svelte:head>

{#snippet figure(title: string, cents: number)}
	<h2 class="text-sm {mutedClass}">{title}</h2>
	<p class="text-3xl font-semibold tracking-tight tabular-nums {colorOf(cents)}">
		{formatCents(cents)}
	</p>
{/snippet}

{#snippet entry(title: string, value: string)}
	<div class="flex flex-wrap justify-between gap-x-3">
		<dt>{title}</dt>
		<dd class="ml-auto">{value}</dd>
	</div>
{/snippet}

{#snippet status(title: string, figures: YearToDate)}
	<div>
		<dt class="sr-only">{title}</dt>
		<dd class={['font-medium', colorOf(figures.status === 'behind' ? -1 : 1)]}>{figures.label}</dd>
	</div>
{/snippet}

{#snippet reimbursable(cents: number)}
	{#if isCounted && cents !== 0}
		{@render entry(
			`Reimbursable, ${cents > 0 ? 'paid back' : 'paid out'}`,
			formatCents(Math.abs(cents))
		)}
	{/if}
{/snippet}

{#snippet reimbursableSwitch()}
	<SavedSwitch
		action="?month={data.month}&/countReimbursable"
		name="countReimbursable"
		label="Count Reimbursable"
		help="Money out lowers the surplus, and money back raises it."
		buttonText="Update surplus"
		bind:checked={countReimbursable}
	/>
{/snippet}

<ArrangeHeading
	title="Overview"
	href="{PAGE}?month={data.month}"
	canArrange={preferences.showRearrange}
	isArranging={data.isArranging}
	help="Drag a category by its handle. The arrow keys work on a handle too. Only you see this order, on your phone as well."
>
	<div class="mr-auto w-72">
		<MonthPicker applied={data.month} {...data.picker} path={PAGE} />
	</div>
</ArrangeHeading>

{#if data.isArranging}
	<div class="grid items-start gap-4 lg:grid-cols-2">
		{#each lists as { title, rows } (title)}
			<section aria-label={title} class="{cardClass} overflow-hidden">
				<h2 class="border-b border-stone-200 px-4 py-2 font-medium dark:border-stone-800">
					{title}
				</h2>
				<ArrangeCategories categories={rows.map((r) => r.category)} month={data.month} />
			</section>
		{/each}
	</div>
{:else}
	<div class="@container -mt-2 flex flex-col gap-4">
		<!-- Two or four across, so that none is left on a line of its own -->
		<div
			class={[
				'grid gap-4',
				progress
					? 'grid-cols-2 @min-[60rem]:grid-cols-[1.25fr_1fr_1.25fr_0.75fr]'
					: 'grid-cols-2 @min-[44rem]:grid-cols-3'
			]}
		>
			<section aria-label="Running total" class="{cardClass} px-4 pt-3 text-sm">
				<RunningTotal
					month={data.month}
					monthName={data.monthName}
					start={data.start}
					expected={data.expected && {
						start: data.expected.start,
						surplusCents: surplusOf(data.expected.summary, isCounted),
						hasOpen: data.expected.hasOpen
					}}
					{surplusCents}
					countReimbursable={isCounted}
					isEditing={data.isEditingStart}
					path={PAGE}
					result={form}
				/>
			</section>
			<section aria-label="Month" class="{cardClass} px-4 py-3 text-sm">
				{@render figure(`${data.monthName} surplus`, surplusCents)}
				{#if expectedSurplusCents !== null}
					<p class="tabular-nums {mutedClass}">
						Expected at month end: {formatCents(expectedSurplusCents)}
					</p>
				{/if}
				<dl class="mt-2 tabular-nums">
					{@render entry('Income received', formatCents(summary.incomeTotals.actualCents))}
					{@render entry('Total spending', formatCents(summary.expenseTotals.actualCents))}
					{@render reimbursable(summary.reimbursableCents)}
				</dl>
			</section>
			<section aria-label="Year" class="{cardClass} px-4 py-3 text-sm">
				{#if yearSummary.yearToDate}
					{const toDate = $derived(yearSummary.yearToDate)}
					{@render figure(`${data.year} surplus to date`, surplusOf(toDate, isCounted))}
					{#if expectedYearCents !== null}
						<p class="tabular-nums {mutedClass}">
							Expected at year end: {formatCents(expectedYearCents)}
						</p>
					{/if}
					<dl class="mt-2 tabular-nums">
						{@render status('Income', toDate.income)}
						{@render status('Spending', toDate.expenses)}
						{@render reimbursable(toDate.reimbursableCents)}
					</dl>
				{:else}
					<h2 class={mutedClass}>{data.year} surplus to date</h2>
					<p class="mt-1">{data.year} hasn't started, so there is nothing to compare yet.</p>
				{/if}
			</section>
			{#if progress}
				<section aria-label="Year passed" class="{cardClass} px-4 py-3 text-sm">
					<h2 class={mutedClass}>Year passed</h2>
					<p class="text-3xl font-semibold tracking-tight tabular-nums">
						{progress.percentage.toFixed(1)}%
					</p>
					<dl class="mt-2 tabular-nums">
						{@render entry('Day', `${progress.day} of ${progress.days}`)}
						{#if yearSummary.incomeTotals.percentUsedBp !== null}
							{@render entry(
								'Income plan',
								formatPercentage(yearSummary.incomeTotals.percentUsedBp / 100)
							)}
						{/if}
						{#if yearSummary.expenseTotals.percentUsedBp !== null}
							{@render entry(
								'Spending plan',
								formatPercentage(yearSummary.expenseTotals.percentUsedBp / 100)
							)}
						{/if}
					</dl>
				</section>
			{/if}
		</div>

		<div class="grid items-start gap-4 @min-[68rem]:grid-cols-[minmax(0,1fr)_19rem]">
			<div class="flex min-w-0 flex-col gap-4">
				<OverviewTable
					month={data.month}
					monthName={data.monthName}
					year={data.year}
					lastDay={data.lastDay}
					isFuture={data.isFuture}
					{summary}
					{yearSummary}
					expected={data.expected?.summary}
					expectedYear={data.expectedYear?.summary}
					showShare={preferences.showExtraStats}
					reimbursableSwitch={preferences.showReimbursableSwitch &&
					summary.uncounted.some((r) => isReimbursable(r.category))
						? reimbursableSwitch
						: undefined}
				/>
				<section aria-labelledby="monthly" class="{cardClass} overflow-hidden">
					<h2 id="monthly" class="px-3 py-2 font-medium">Monthly summary, {data.year}</h2>
					<table class="w-full text-[0.8125rem] tabular-nums">
						<thead
							class="border-y border-stone-200 bg-stone-100 text-xs text-stone-700 dark:border-stone-800 dark:bg-stone-800 dark:text-stone-300"
						>
							<tr>
								<th scope="col" class="px-3 py-1.5 text-left font-medium">Month</th>
								{#each ['Income', 'Planned income', 'Expenses', 'Planned expenses', ...(showsReimbursable ? ['Reimbursable'] : []), 'Surplus'] as title (title)}
									<th scope="col" class="{numberClass} font-medium">{title}</th>
								{/each}
							</tr>
						</thead>
						<tbody class="divide-y divide-stone-200 dark:divide-stone-800">
							{#each yearSummary.monthly as m (m.month)}
								{const value = $derived(monthText({ year: data.year, month: m.month }))}
								{const cents = $derived(surplusOf(m, isCounted))}
								<tr class={[value === data.month && 'bg-emerald-50 dark:bg-emerald-950']}>
									<th scope="row" class="px-3 py-1.5 text-left font-medium">
										<a
											href={resolve(`/(app)/overview?month=${value}`)}
											aria-current={value === data.month ? 'true' : undefined}
											class="underline decoration-stone-400 underline-offset-2 hover:decoration-2"
										>
											{formatMonth({ year: data.year, month: m.month }).split(' ')[0]}
										</a>
									</th>
									<td class={numberClass}>{formatCents(m.actualIncomeCents)}</td>
									<td class="{numberClass} {mutedClass}">{formatCents(m.plannedIncomeCents)}</td>
									<td class={numberClass}>{formatCents(m.actualExpensesCents)}</td>
									<td class="{numberClass} {mutedClass}">{formatCents(m.plannedExpensesCents)}</td>
									{#if showsReimbursable}
										<td class={numberClass}>{formatCents(m.reimbursableCents)}</td>
									{/if}
									<td
										class={[
											numberClass,
											'font-medium',
											cents < 0 && 'text-red-800 dark:text-red-300'
										]}
									>
										{formatCents(cents)}
									</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</section>
			</div>

			<div class="grid items-start gap-4 @min-[44rem]:grid-cols-2 @min-[68rem]:grid-cols-1">
				{#if preferences.showCharts && slices.length > 0}
					<section aria-label="Spending chart" class="{cardClass} p-4 text-sm">
						<SpendingPie
							{slices}
							hasRefunds={spending.some((r) => r.actualCents < 0)}
							hrefOf={transactionsOf}
							isNarrow
						/>
					</section>
				{/if}
				<div class="flex min-w-0 flex-col gap-4">
					{#if preferences.showCharts}
						<section aria-labelledby="chart" class="{cardClass} p-4">
							<h2 id="chart" class="font-medium">Income and expenses, {data.year}</h2>
							<IncomeExpensesChart year={data.year} monthly={yearSummary.monthly} isNarrow />
						</section>
					{/if}
					<section aria-labelledby="accounts" class="{cardClass} overflow-hidden">
						<h2 id="accounts" class="px-3 py-2 font-medium">Accounts, {data.monthName}</h2>
						<table class="w-full text-[0.8125rem] tabular-nums">
							<thead
								class="border-y border-stone-200 bg-stone-100 text-xs text-stone-700 dark:border-stone-800 dark:bg-stone-800 dark:text-stone-300"
							>
								<tr>
									<th scope="col" class="px-3 py-1.5 text-left font-medium">Account</th>
									<th scope="col" class="{numberClass} font-medium">In</th>
									<th scope="col" class="{numberClass} pr-3 font-medium">Out</th>
								</tr>
							</thead>
							<tbody class="divide-y divide-stone-200 dark:divide-stone-800">
								{#each data.accounts as { id, name, moneyInCents, moneyOutCents } (id)}
									<tr>
										<th scope="row" class="px-3 py-1.5 text-left font-medium wrap-anywhere">
											{name}
										</th>
										<td class={numberClass}>{formatCents(moneyInCents)}</td>
										<td class="{numberClass} pr-3">{formatCents(moneyOutCents)}</td>
									</tr>
								{/each}
							</tbody>
						</table>
					</section>
				</div>
			</div>
		</div>
	</div>
{/if}
