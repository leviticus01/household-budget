<script lang="ts">
	import { resolve } from '$app/paths';
	import type { Snippet } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import { formatMonth, monthText } from '#lib/domain/dates.ts';
	import {
		formatIncomeOutlook,
		formatSpendingOutlook,
		outlookOf,
		type Outlook
	} from '#lib/domain/expected.ts';
	import { formatCents, sum } from '#lib/domain/money.ts';
	import {
		formatPercentage,
		percentageOf,
		type CategoryList,
		type IncomeRow,
		type MonthRow,
		type MonthSummary
	} from '#lib/domain/month.ts';
	import { isReimbursable } from '#lib/domain/transactions.ts';
	import type { YearFigures, YearSummary } from '#lib/domain/year.ts';
	import ProgressBar from './ProgressBar.svelte';
	import { cardClass } from './styles.ts';

	interface Props {
		/** YYYY-MM */
		month: string;
		monthName: string;
		year: number;
		/** The last day that the year's figures cover. */
		lastDay: string;
		isFuture: boolean;
		summary: MonthSummary;
		yearSummary: YearSummary;
		/** The same with everything still expected, while that is shown. */
		expected?: MonthSummary;
		expectedYear?: YearSummary;
		/** Whether to show each category's share of the month's income. */
		showShare: boolean;
		/** Goes under the last Reimbursable category. */
		reimbursableSwitch?: Snippet;
	}

	let {
		month,
		monthName,
		year,
		lastDay,
		isFuture,
		summary,
		yearSummary,
		expected,
		expectedYear,
		showShare,
		reimbursableSwitch
	}: Props = $props();

	const uid = $props.id();

	/** Totals have the same figures as a category, without one to open. */
	interface Line {
		id: number | null;
		name: string;
		month: { plannedCents: number; actualCents: number; remainingCents: number } | null;
		percentBp: number | null;
		year: YearFigures;
		outlook: Outlook | undefined;
		yearOutlook: Outlook | undefined;
	}

	interface Group {
		list: CategoryList;
		title: string;
		/** What happened to the money. */
		verb: string;
		lines: Line[];
		total: Line | null;
	}

	type Totals = { plannedCents: number; actualCents: number };
	const withRemaining = ({ plannedCents, actualCents }: Totals) => ({
		plannedCents,
		actualCents,
		remainingCents: plannedCents - actualCents
	});
	const yearOutlookOf = (real: YearFigures, all: YearFigures | undefined) =>
		outlookOf(
			{ actualCents: real.spentToDateCents },
			all && {
				actualCents: sum(all.months.map((m) => m.actualCents)),
				plannedCents: all.annualBudgetCents
			}
		);

	/** The year has every category that the month has, in the same order. */
	function linesOf(list: CategoryList): Line[] {
		const find = (rows: (MonthRow | IncomeRow)[] | undefined, id: number) =>
			rows?.find((row) => row.category.id === id);
		return yearSummary[list].map(({ category, ...figures }) => {
			const row = find(summary[list], category.id);
			const expectedRow = find(expected?.[list], category.id);
			const expectedFigures = expectedYear?.[list].find((r) => r.category.id === category.id);
			return {
				id: category.id,
				name: `${category.name}${category.active ? '' : ' (archived)'}`,
				month: row ? withRemaining(row) : null,
				percentBp: row?.percentBp ?? null,
				year: figures,
				outlook: outlookOf(row ?? { actualCents: 0 }, expectedRow),
				yearOutlook: yearOutlookOf(figures, expectedFigures)
			};
		});
	}
	const totalOf = (name: string, totals: 'expenseTotals' | 'incomeTotals'): Line => ({
		id: null,
		name,
		month: withRemaining(summary[totals]),
		percentBp: null,
		year: yearSummary[totals],
		outlook: outlookOf(summary[totals], expected?.[totals]),
		yearOutlook: yearOutlookOf(yearSummary[totals], expectedYear?.[totals])
	});

	const groups = $derived.by(() => {
		const saving = linesOf('saving');
		const spending = totalOf('Total spending', 'expenseTotals');
		const all: Group[] = [
			{
				list: 'expenses',
				title: 'Expenses',
				verb: 'Spent',
				lines: linesOf('expenses'),
				total: saving.length > 0 ? null : spending
			},
			// It counts as spending, so the total comes after both
			{ list: 'saving', title: 'Set aside', verb: 'Set aside', lines: saving, total: spending },
			{
				list: 'income',
				title: 'Income',
				verb: 'Received',
				lines: linesOf('income'),
				total: totalOf('Total income', 'incomeTotals')
			},
			{
				list: 'uncounted',
				title: 'Not counted in income or spending',
				verb: 'Amount',
				lines: linesOf('uncounted'),
				total: null
			}
		];
		return all.filter(({ list, lines }) => lines.length > 0 || list === 'expenses');
	});

	const lastReimbursableId = $derived(
		yearSummary.uncounted.findLast((r) => isReimbursable(r.category))?.category.id
	);
	const incomeCents = $derived(summary.incomeTotals.actualCents);
	const columnCount = $derived(8 + (showShare ? 1 : 0) + (expected ? 1 : 0));

	/** The categories whose 12 months are shown. They stay open when the month changes. */
	const opened = new SvelteSet<number>();

	const isOver = (list: CategoryList, remainingCents: number) =>
		list !== 'income' && remainingCents < 0;

	/** What is left of a budget, or how far income is from its plan. */
	function leftText(list: CategoryList, remainingCents: number): string {
		const size = formatCents(Math.abs(remainingCents));
		if (list !== 'income') return remainingCents < 0 ? `${size} over` : size;
		if (remainingCents === 0) return 'On plan';
		return `${size} ${remainingCents < 0 ? 'above' : 'below'}`;
	}

	const monthHref = (id: number, value = month) =>
		resolve(`/(app)/transactions?view=search&month=${value}&category=${id}`);
	const yearHref = (id: number) =>
		resolve(`/(app)/transactions?view=search&category=${id}&from=${year}-01-01&to=${lastDay}`);
	const shortMonth = (index: number) =>
		formatMonth({ year, month: index + 1 })
			.split(' ')[0]
			.slice(0, 3);

	const headClass = 'px-1.5 py-1.5 text-right align-bottom font-medium whitespace-nowrap';
	const cellClass = 'px-1.5 py-1.5 text-right align-top whitespace-nowrap';
	const yearEdge = 'border-l border-stone-200 dark:border-stone-800';
	const overClass = 'font-semibold text-red-800 dark:text-red-300';
	const mutedClass = 'text-stone-600 dark:text-stone-400';
	const linkClass = 'underline decoration-stone-400 underline-offset-2 hover:decoration-2';
	/** Goes when the table is too narrow for every column. */
	const roomyClass = 'hidden @min-[50rem]:table-cell';
</script>

{#snippet actual(cents: number, href: string | null, label: string)}
	{#if href}
		<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved above -->
		<a {href} class={linkClass} aria-label={label}>{formatCents(cents)}</a>
	{:else}
		{formatCents(cents)}
	{/if}
{/snippet}

<!-- A column without figures in this group has no heading to read out -->
{#snippet head(text: string | false, extraClass = '')}
	{#if text}
		<th scope="col" class={[headClass, extraClass]}>{text}</th>
	{:else}
		<td class={extraClass}></td>
	{/if}
{/snippet}

{#snippet line(list: CategoryList, item: Line)}
	{const hasPlan = $derived(list !== 'uncounted')}
	{const isIncome = $derived(list === 'income')}
	{const isOpen = $derived(item.id !== null && opened.has(item.id))}
	{const share = $derived(
		item.month === null ? null : percentageOf(item.month.actualCents, incomeCents)
	)}
	<tr
		class={[
			'border-t border-stone-200 dark:border-stone-800',
			item.id === null
				? 'bg-stone-50 font-semibold dark:bg-stone-950/40'
				: 'hover:bg-stone-50 dark:hover:bg-stone-800/50'
		]}
	>
		<th scope="row" class="px-1.5 py-0.5 text-left align-top font-medium">
			{#if item.id === null}
				<span class="block py-1 pl-6 font-semibold">{item.name}</span>
			{:else}
				{const id = $derived(item.id)}
				<button
					type="button"
					aria-expanded={isOpen}
					aria-controls={isOpen ? `${uid}-${id}` : undefined}
					onclick={() => (isOpen ? opened.delete(id) : opened.add(id))}
					class="flex min-h-7 w-full items-center gap-1 rounded-md px-0.5 text-left hover:bg-stone-200 dark:hover:bg-stone-700"
				>
					<svg
						viewBox="0 0 24 24"
						class={['size-4 shrink-0 transition-transform', isOpen && 'rotate-90']}
						fill="none"
						stroke="currentColor"
						stroke-width="2.5"
						stroke-linecap="round"
						stroke-linejoin="round"
						aria-hidden="true"
					>
						<path d="M9 5l7 7-7 7" />
					</svg>
					<span class="min-w-0 wrap-anywhere">{item.name}</span>
				</button>
			{/if}
		</th>
		<!-- An archived category has no figures in a month without transactions -->
		<td class={cellClass}>
			{hasPlan && item.month ? formatCents(item.month.plannedCents) : ''}
		</td>
		<td class={cellClass}>
			{#if item.month}
				{@render actual(
					item.month.actualCents,
					item.id === null ? null : monthHref(item.id),
					`${formatCents(item.month.actualCents)}, ${item.name} in ${monthName}`
				)}
			{/if}
		</td>
		<td class={cellClass}>
			{#if hasPlan && item.month}
				{const { remainingCents, actualCents, plannedCents } = $derived(item.month)}
				<span class={[isOver(list, remainingCents) && overClass]}>
					{leftText(list, remainingCents)}
				</span>
				<ProgressBar
					{actualCents}
					{plannedCents}
					isOver={isOver(list, remainingCents)}
					outlook={item.outlook}
					{isIncome}
					isThin
				/>
			{/if}
		</td>
		{#if expected}
			<td class={cellClass}>
				{#if item.outlook}
					{const after = $derived(item.outlook.plannedCents - item.outlook.actualCents)}
					<span
						title={hasPlan
							? isIncome
								? formatIncomeOutlook(item.outlook)
								: formatSpendingOutlook(item.outlook)
							: undefined}
						class={hasPlan && isOver(list, after) ? overClass : mutedClass}
					>
						{formatCents(item.outlook.expectedCents)}
					</span>
				{/if}
			</td>
		{/if}
		{#if showShare}
			<td class={[cellClass, roomyClass, mutedClass]}>
				{share === null ? '' : formatPercentage(share)}
			</td>
		{/if}
		<td class={[cellClass, yearEdge]}>
			{hasPlan ? formatCents(item.year.annualBudgetCents) : ''}
		</td>
		<td class={cellClass}>
			{@render actual(
				item.year.spentToDateCents,
				item.id === null ? null : yearHref(item.id),
				`${formatCents(item.year.spentToDateCents)}, ${item.name} in ${year} to date`
			)}
		</td>
		<td class={cellClass}>
			{#if hasPlan}
				<span class={[isOver(list, item.year.annualRemainingCents) && overClass]}>
					{leftText(list, item.year.annualRemainingCents)}
				</span>
			{/if}
		</td>
		<td class={cellClass}>
			{#if hasPlan && item.year.percentUsedBp !== null}
				{formatPercentage(item.year.percentUsedBp / 100)}
				<ProgressBar
					actualCents={item.year.spentToDateCents}
					plannedCents={item.year.annualBudgetCents}
					isOver={isOver(list, item.year.annualRemainingCents)}
					outlook={item.yearOutlook}
					{isIncome}
					isThin
				/>
			{/if}
		</td>
	</tr>
	{#if item.id !== null && isOpen}
		{const id = $derived(item.id)}
		<tr id="{uid}-{id}">
			<td colspan={columnCount} class="bg-stone-50 px-3 pt-2 pb-3 dark:bg-stone-950/40">
				<ul
					aria-label="{item.name} in {year}, by month"
					class="grid grid-cols-6 gap-x-3 gap-y-2 @min-[62rem]:grid-cols-12 @min-[62rem]:gap-x-1.5"
				>
					{#each item.year.months as figures, i (i)}
						{const value = $derived(monthText({ year, month: i + 1 }))}
						<li
							class={[
								'rounded-md px-1.5 py-1',
								value === month && 'bg-emerald-50 dark:bg-emerald-950'
							]}
						>
							<span class="block {mutedClass}">{shortMonth(i)}</span>
							{@render actual(
								figures.actualCents,
								monthHref(id, value),
								`${formatCents(figures.actualCents)}, ${item.name} in ${formatMonth({ year, month: i + 1 })}`
							)}
							{#if hasPlan}
								<span
									class={[
										'block text-xs',
										isOver(list, figures.remainingCents) ? overClass : mutedClass
									]}
								>
									{leftText(list, figures.remainingCents)}{isIncome || figures.remainingCents < 0
										? ''
										: ' left'}
								</span>
							{/if}
						</li>
					{/each}
				</ul>
				<p class="mt-2 {mutedClass}">
					{#if item.year.averagePerElapsedMonthCents !== null}
						Average per month so far: {formatCents(item.year.averagePerElapsedMonthCents)}.
					{/if}
					{#if item.percentBp !== null}
						{monthName}'s budget is {item.percentBp / 100}% of {isFuture
							? 'planned income'
							: 'income'}.
					{/if}
					{#if item.outlook && hasPlan}
						{monthName}: {isIncome
							? formatIncomeOutlook(item.outlook)
							: formatSpendingOutlook(item.outlook)}.
					{/if}
					{#if item.yearOutlook && hasPlan}
						{year}: {isIncome
							? formatIncomeOutlook(item.yearOutlook)
							: formatSpendingOutlook(item.yearOutlook)}.
					{/if}
					{#if sum(item.year.months.map((m) => m.actualCents)) !== item.year.spentToDateCents}
						The months include transactions dated after today. The year's figures don't yet.
					{/if}
				</p>
			</td>
		</tr>
	{/if}
{/snippet}

<section aria-labelledby="{uid}-title" class="@container {cardClass}">
	<h2 id="{uid}-title" class="sr-only">Categories</h2>
	<table class="w-full text-[0.8125rem] tabular-nums">
		<caption class="sr-only">
			Each category in {monthName} and in {year}. A category opens to its 12 months.
		</caption>
		<thead>
			<tr>
				<td></td>
				<th
					scope="colgroup"
					colspan={3 + (expected ? 1 : 0)}
					class="px-1.5 pt-2.5 pb-1 pl-4 text-left text-sm font-semibold"
				>
					{monthName}
				</th>
				{#if showShare}<td class={roomyClass}></td>{/if}
				<th
					scope="colgroup"
					colspan="4"
					class="px-1.5 pt-2.5 pb-1 pl-4 text-left text-sm font-semibold {yearEdge}"
				>
					{year} to date
				</th>
			</tr>
		</thead>
		{#each groups as { list, title, verb, lines, total } (list)}
			<tbody>
				<tr
					class="border-t border-stone-200 bg-stone-100 text-xs text-stone-700 dark:border-stone-800 dark:bg-stone-800 dark:text-stone-300"
				>
					<th scope="col" class="px-3 py-1.5 text-left text-sm font-semibold">{title}</th>
					{const hasPlan = $derived(list !== 'uncounted')}
					{const left = $derived(list === 'income' ? 'Against plan' : 'Left')}
					{@render head(hasPlan && 'Planned')}
					{@render head(verb)}
					{@render head(hasPlan && left)}
					{#if expected}{@render head('Expected')}{/if}
					{#if showShare}{@render head('Of income', roomyClass)}{/if}
					{@render head(hasPlan && 'Full year', yearEdge)}
					{@render head(verb)}
					{@render head(hasPlan && left)}
					{@render head(hasPlan && (list === 'income' ? 'Of plan' : 'Used'))}
				</tr>
				{#each lines as item (item.id)}
					{@render line(list, item)}
					{#if item.id === lastReimbursableId && reimbursableSwitch}
						<tr>
							<td colspan={columnCount} class="px-3 pt-1 pb-3">
								<div class="max-w-md pl-4 text-sm">{@render reimbursableSwitch()}</div>
							</td>
						</tr>
					{/if}
				{/each}
				{#if total}{@render line(list, total)}{/if}
			</tbody>
		{/each}
	</table>
</section>
