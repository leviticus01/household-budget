<script lang="ts">
	import { afterNavigate } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { tick, untrack } from 'svelte';
	import {
		describeFilters,
		NO_FILTERS,
		SORTS,
		type SearchValues,
		type Sort
	} from '#lib/transaction-search.ts';
	import type { Account, Category } from '#lib/domain/types.ts';
	import AccountOptions from './AccountOptions.svelte';
	import CategoryOptions from './CategoryOptions.svelte';
	import Field from './Field.svelte';
	import { cardClass, inputClass, primaryButtonClass, secondaryButtonClass } from './styles.ts';

	interface Props {
		/** The filters that the list below is using. */
		applied: SearchValues;
		errors: { from?: string; to?: string; min?: string; max?: string };
		/** Whether anything is chosen that could be cleared. */
		isFiltered: boolean;
		months: { value: string; label: string }[];
		accounts: (Account & { name: string; active: boolean })[];
		categories: Category[];
		people: { id: number; name: string }[];
	}

	let { applied, errors, isFiltered, months, accounts, categories, people }: Props = $props();

	// Only the desktop table can set these. They are kept and named here, so that nothing narrows the
	// list by surprise after the window is made smaller.
	const DESKTOP_ONLY = ['flags', 'by', 'description', 'notes'] as const;
	const alsoBy = $derived(
		describeFilters(
			{ ...NO_FILTERS, ...Object.fromEntries(DESKTOP_ONLY.map((f) => [f, applied[f]])) },
			{ months, accounts, categories, people },
			String
		).map(({ label }) => label)
	);
	const countIn = (values: string) => values.split(',').length;

	let form: HTMLFormElement;

	// The selects start undefined to keep a choice made before Svelte starts; see TransactionForm
	let month = $state<string>();
	let sort = $state<string>();
	let account = $state<string>();
	let category = $state<string>();
	let pending = $state<string>();
	let reimbursed = $state<string>();
	let q = $state(untrack(() => applied.q));
	let from = $state(untrack(() => applied.from));
	let to = $state(untrack(() => applied.to));
	let min = $state(untrack(() => applied.min));
	let max = $state(untrack(() => applied.max));

	const usesMore = $derived(
		Boolean(
			applied.from ||
			applied.to ||
			applied.min ||
			applied.max ||
			applied.pending ||
			applied.reimbursed
		)
	);
	let isMoreOpen = $state(untrack(() => usesMore));

	afterNavigate(({ type }) => {
		if (usesMore) isMoreOpen = true;
		const chosen = {
			month,
			sort,
			account,
			category,
			q,
			from,
			to,
			min,
			max,
			pending,
			reimbursed
		};
		const names = Object.keys(chosen) as (keyof typeof chosen)[];
		if (names.every((name) => chosen[name] === applied[name])) return;
		if (type === 'enter') {
			// Something was changed while the page was still loading, so apply it now
			form.requestSubmit();
		} else {
			({ month, sort, account, category, q, from, to, min, max, pending, reimbursed } = applied);
		}
	});

	const apply = () => form.requestSubmit();

	/** A month and a range of dates replace each other. The server drops the month for a range. */
	async function applyMonth() {
		from = to = '';
		await tick();
		apply();
	}
</script>

<form
	bind:this={form}
	action={resolve('/(app)/transactions')}
	data-sveltekit-reset="false"
	role="search"
	aria-label="Search transactions"
	class="{cardClass} grid grid-cols-2 gap-3 p-4"
>
	<input type="hidden" name="view" value="search" />
	{#each DESKTOP_ONLY as name (name)}
		{#if applied[name]}<input type="hidden" {name} value={applied[name]} />{/if}
	{/each}
	{#if alsoBy.length > 0}
		<p class="col-span-2 text-sm wrap-anywhere">Also filtered by {alsoBy.join(', ')}</p>
	{/if}
	<div class="col-span-2">
		<Field label="Text">
			{#snippet control(attributes)}
				<input
					{...attributes}
					name="q"
					type="search"
					bind:value={q}
					enterkeyhint="search"
					autocomplete="off"
					class={inputClass}
				/>
			{/snippet}
		</Field>
	</div>
	<Field label="Month">
		{#snippet control(attributes)}
			<select
				{...attributes}
				name="month"
				bind:value={month}
				defaultValue={applied.month}
				onchange={applyMonth}
				class={inputClass}
			>
				{#each months as { value, label } (value)}
					<option {value}>{label}</option>
				{/each}
			</select>
		{/snippet}
	</Field>
	<Field label="Sort">
		{#snippet control(attributes)}
			<select
				{...attributes}
				name="sort"
				bind:value={sort}
				defaultValue={applied.sort}
				onchange={apply}
				class={inputClass}
			>
				<option value="newest">Newest first</option>
				<option value="oldest">Oldest first</option>
				{#if applied.sort !== 'newest' && applied.sort !== 'oldest'}
					<option value={applied.sort}>{SORTS[applied.sort as Sort]}</option>
				{/if}
			</select>
		{/snippet}
	</Field>
	<Field label="Account">
		{#snippet control(attributes)}
			<select
				{...attributes}
				name="account"
				bind:value={account}
				defaultValue={applied.account}
				onchange={apply}
				class={inputClass}
			>
				<option value="">All</option>
				{#if applied.account.includes(',')}
					<option value={applied.account}>{countIn(applied.account)} accounts</option>
				{/if}
				<AccountOptions {accounts} />
			</select>
		{/snippet}
	</Field>
	<Field label="Category">
		{#snippet control(attributes)}
			<select
				{...attributes}
				name="category"
				bind:value={category}
				defaultValue={applied.category}
				onchange={apply}
				class={inputClass}
			>
				<option value="">All</option>
				{#if applied.category.includes(',')}
					<option value={applied.category}>{countIn(applied.category)} categories</option>
				{/if}
				<CategoryOptions {categories} />
			</select>
		{/snippet}
	</Field>
	<details bind:open={isMoreOpen} class="col-span-2">
		<summary class="flex min-h-11 cursor-pointer items-center font-medium">
			<span aria-hidden="true" class="mr-2">{isMoreOpen ? '−' : '+'}</span>Dates, amounts and status
		</summary>
		<div class="mt-1 grid grid-cols-2 gap-3">
			<Field label="From date" error={errors.from}>
				{#snippet control(attributes)}
					<input
						{...attributes}
						name="from"
						type="date"
						bind:value={from}
						class="{inputClass} appearance-none"
					/>
				{/snippet}
			</Field>
			<Field label="To date" error={errors.to}>
				{#snippet control(attributes)}
					<input
						{...attributes}
						name="to"
						type="date"
						bind:value={to}
						class="{inputClass} appearance-none"
					/>
				{/snippet}
			</Field>
			<Field label="Smallest amount" error={errors.min}>
				{#snippet control(attributes)}
					<input
						{...attributes}
						name="min"
						bind:value={min}
						inputmode="decimal"
						enterkeyhint="search"
						autocomplete="off"
						placeholder="0.00"
						class={inputClass}
					/>
				{/snippet}
			</Field>
			<Field label="Largest amount" error={errors.max}>
				{#snippet control(attributes)}
					<input
						{...attributes}
						name="max"
						bind:value={max}
						inputmode="decimal"
						enterkeyhint="search"
						autocomplete="off"
						placeholder="Any"
						class={inputClass}
					/>
				{/snippet}
			</Field>
			<Field label="Pending">
				{#snippet control(attributes)}
					<select
						{...attributes}
						name="pending"
						bind:value={pending}
						defaultValue={applied.pending}
						onchange={apply}
						class={inputClass}
					>
						<option value="">Any</option>
						<option value="yes">Pending</option>
						<option value="no">Not pending</option>
					</select>
				{/snippet}
			</Field>
			<Field label="Reimbursed">
				{#snippet control(attributes)}
					<select
						{...attributes}
						name="reimbursed"
						bind:value={reimbursed}
						defaultValue={applied.reimbursed}
						onchange={apply}
						class={inputClass}
					>
						<option value="">Any</option>
						<option value="yes">Reimbursed</option>
						<option value="no">Still owed</option>
					</select>
				{/snippet}
			</Field>
		</div>
	</details>
	<div class="col-span-2 flex gap-3">
		<button class="{primaryButtonClass} flex-1">Search</button>
		{#if isFiltered}
			<a
				href={resolve('/(app)/transactions?view=search')}
				data-sveltekit-reset="false"
				class={secondaryButtonClass}
			>
				Clear
			</a>
		{/if}
	</div>
</form>
