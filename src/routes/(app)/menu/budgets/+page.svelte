<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { fromAction } from 'svelte/attachments';
	import { FormSave } from '#lib/components/form-save.svelte.ts';
	import MonthBudgets from '#lib/components/MonthBudgets.svelte';
	import Notice from '#lib/components/Notice.svelte';
	import PlanForm from '#lib/components/PlanForm.svelte';
	import SettingsGroup from '#lib/components/SettingsGroup.svelte';
	import MenuHeading from '#lib/components/MenuHeading.svelte';
	import SettingsRow from '#lib/components/SettingsRow.svelte';
	import StepLink from '#lib/components/StepLink.svelte';
	import { cardClass, secondaryButtonClass } from '#lib/components/styles.ts';
	import { formatMonthPlans, formatPlan, planTotals } from '#lib/domain/budgets.ts';
	import { formatMonth } from '#lib/domain/dates.ts';
	import { formatCents, toDollarsInput } from '#lib/domain/money.ts';
	import { pageTitle } from '#lib/page-title.ts';
	import type { PlanFormValues } from '#lib/settings-forms.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	type Row = PageProps['data']['rows'][number];

	const page = $derived(resolve(`/(app)/menu/budgets?year=${data.year}`));

	const monthNames = Array.from(
		{ length: 12 },
		(_, i) => formatMonth({ year: 2000, month: i + 1 }).split(' ')[0]
	);
	const fromNames = monthNames.map((name, i) => (i === 0 ? 'The whole year' : `${name} on`));

	// A failed save comes back without `edit` in the address when JavaScript is off
	const editingId = $derived(form?.failed?.categoryId ?? data.editingId);

	const groups = $derived(
		[
			{ title: 'Expenses', rows: data.rows.filter((r) => r.list === 'expenses') },
			{ title: 'Income', rows: data.rows.filter((r) => r.list === 'income') },
			{ title: 'Set aside', rows: data.rows.filter((r) => r.list === 'saving') }
		].filter((group) => group.rows.length > 0)
	);

	const totals = $derived(planTotals(data.rows));
	const totalRows = $derived([
		{ title: 'Income', ...totals.income },
		{ title: 'Expenses', ...totals.expenses },
		{ title: 'Set aside', ...totals.saving },
		{ title: 'Left over', ...totals.leftOver }
	]);
	const notes = $derived(
		[
			data.rows.some((r) => r.category.active && r.budget && r.budget.percentBp !== null) &&
				'Percentages are of planned income.',
			data.rows.some((r) => r.category.active && r.months.length > 0) &&
				'Budgets for single months count only in the year.',
			data.rows.some((r) => !r.category.active) && "Archived categories aren't included."
		].filter((note) => note !== false)
	);

	const valueText = ({ budget }: Row) =>
		budget ? `${formatPlan(budget)}${budget.percentBp === null ? ' / mo' : ''}` : 'No budget';

	function failedValues(row: Row, which: 'year' | 'month'): PlanFormValues | null {
		const failed = form?.failed;
		return failed?.categoryId === row.category.id && failed.form === which ? failed.values : null;
	}

	function savedValues({ budget }: Row): PlanFormValues {
		if (!budget) return { rule: 'fixed', size: '', month: '1' };
		return {
			rule: budget.rule,
			size:
				budget.percentBp === null
					? toDollarsInput(budget.amountCents ?? 0)
					: String(budget.percentBp / 100),
			month: '1'
		};
	}

	/** Saving starts from the top of the page again, so go back to the category. */
	function returnTo({ category }: Row) {
		const row = document.getElementById(`category-${category.id}`);
		row?.scrollIntoView({ block: 'nearest' });
		row?.querySelector('a')?.focus({ preventScroll: true });
	}

	const copy = new FormSave(
		'This may not have worked. Check your connection, then reload the page.'
	);
</script>

<svelte:head>
	<title>{pageTitle(`Plan Budget Amounts ${data.year}`)}</title>
</svelte:head>

{#snippet step(year: number | null, label: string, direction: 'back' | 'forward')}
	{#if year}
		<StepLink
			href={resolve(`/(app)/menu/budgets?year=${year}`)}
			label="{label}, {year}"
			{direction}
		/>
	{/if}
{/snippet}

<MenuHeading title="Plan Budget Amounts" />
<nav aria-label="Year" class="flex items-center justify-between gap-3">
	{@render step(data.beside.previous, 'Previous year', 'back')}
	<span class="mx-auto text-lg font-medium tabular-nums">{data.year}</span>
	{@render step(data.beside.next, 'Next year', 'forward')}
</nav>

{#if form && 'categoryId' in form && form.categoryId === null}<Notice result={form} />{/if}
{#if copy.problem}<Notice result={{ problem: copy.problem }} />{/if}

{#if data.copyCount > 0}
	<form
		method="POST"
		action="?year={data.year}&/copy"
		class="{cardClass} flex flex-col gap-3 p-4 lg:p-3"
		{@attach fromAction(enhance, () => copy.submit)}
	>
		<p class="text-sm text-stone-600 dark:text-stone-400">
			{data.copyCount === 1 ? '1 category has' : `${data.copyCount} categories have`} a {data.year -
				1} budget but none for {data.year}. Budgets for single months aren't copied, and nothing
			here is replaced.
		</p>
		<button disabled={copy.submitting} class={secondaryButtonClass}>
			Copy {data.year - 1} budgets
		</button>
	</form>
{/if}

{#if data.rows.length > 0}
	<section aria-labelledby="totals" class="{cardClass} p-4 lg:px-3 lg:py-2">
		<h2 id="totals" class="text-lg font-medium lg:text-sm lg:font-semibold">Totals</h2>
		<table class="mt-2 w-full tabular-nums lg:mt-0 lg:text-sm">
			<thead class="text-sm text-stone-600 dark:text-stone-400">
				<tr>
					<td></td>
					<th scope="col" class="pl-3 text-right font-normal">Per month</th>
					<th scope="col" class="pl-3 text-right font-normal">Per year</th>
				</tr>
			</thead>
			<tbody>
				{#each totalRows as { title, monthlyCents, annualCents } (title)}
					<tr class="last:border-t last:border-stone-200 dark:last:border-stone-800">
						<th scope="row" class="py-1 text-left font-medium">{title}</th>
						<td
							class={[
								'py-1 pl-3 text-right',
								monthlyCents < 0 && 'font-semibold text-red-800 dark:text-red-300'
							]}
						>
							{formatCents(monthlyCents)}
						</td>
						<td
							class={[
								'py-1 pl-3 text-right',
								annualCents < 0 && 'font-semibold text-red-800 dark:text-red-300'
							]}
						>
							{formatCents(annualCents)}
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
		{#if notes.length > 0}
			<p class="mt-2 text-sm text-stone-600 dark:text-stone-400">{notes.join(' ')}</p>
		{/if}
	</section>
{/if}

{#each groups as { title, rows } (title)}
	<SettingsGroup {title}>
		{#each rows as row (row.category.id)}
			{const isOpen = $derived(row.category.id === editingId)}
			{const id = $derived(row.category.id)}
			<SettingsRow
				id="category-{id}"
				name="{row.category.name}{row.category.active ? '' : ' (archived)'}"
				value={valueText(row)}
				details={row.months.length > 0 ? [`Except ${formatMonthPlans(row.months)}`] : []}
				notice={form && 'categoryId' in form && form.categoryId === id ? form : null}
				href={isOpen ? page : `${page}&edit=${id}`}
				{isOpen}
			>
				{#key data.year}
					<PlanForm
						action="?year={data.year}&/save#category-{id}"
						label="Budget for {row.category.name}"
						categoryId={id}
						canUsePercent={row.canUsePercent}
						initial={failedValues(row, 'year') ?? savedValues(row)}
						errors={failedValues(row, 'year') ? form?.errors : undefined}
						monthLabel="Applies to"
						monthNames={fromNames}
						buttonText="Save"
						onSaved={() => returnTo(row)}
					/>
					<p class="-mt-1 text-sm text-stone-600 dark:text-stone-400">
						Starting from a later month keeps the months before it as they are. Months listed below
						always keep their own budget.
					</p>
					<div class="flex flex-col gap-4 border-t border-stone-200 pt-4 dark:border-stone-800">
						<h3 class="font-medium">Different for one month</h3>
						{#if row.months.length > 0}
							<MonthBudgets
								action="?year={data.year}&edit={id}&/removeMonth#category-{id}"
								categoryId={id}
								months={row.months}
								{monthNames}
								onRemoved={() => returnTo(row)}
							/>
						{/if}
						<PlanForm
							action="?year={data.year}&edit={id}&/saveMonth#category-{id}"
							label="Budget for one month of {row.category.name}"
							categoryId={id}
							canUsePercent={row.canUsePercent}
							initial={failedValues(row, 'month') ?? {
								rule: savedValues(row).rule,
								size: '',
								month: String(data.startMonth)
							}}
							errors={failedValues(row, 'month') ? form?.errors : undefined}
							monthLabel="Month"
							{monthNames}
							buttonText="Set this month"
							onSaved={() => returnTo(row)}
						/>
					</div>
				{/key}
			</SettingsRow>
		{/each}
	</SettingsGroup>
{/each}
