<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { onMount } from 'svelte';
	import { formatShortDay } from '#lib/domain/dates.ts';
	import { formatCents } from '#lib/domain/money.ts';
	import {
		describeFilters,
		NO_FILTERS,
		searchOf,
		type SearchValues
	} from '#lib/transaction-search.ts';
	import { savedTransactionValues } from '#lib/transaction-form.ts';
	import type { PageData } from '../../routes/(app)/transactions/$types.js';
	import ExpectedToDo from './ExpectedToDo.svelte';
	import { useSidePanel } from './side-panel.svelte.ts';
	import { compactButtonClass, compactInputClass } from './styles.ts';
	import TransactionTable from './TransactionTable.svelte';

	let { data }: { data: PageData } = $props();

	const panel = useSidePanel();
	const list = $derived(data.list);
	const values = $derived(list.filters ?? NO_FILTERS);
	const toDoCount = $derived(data.waiting.length + data.toDoTransactions);

	// All keeps its filters while To-Do is open
	let allSearch = $state('view=recent');
	$effect(() => {
		if (list.view !== 'todo') allSearch = list.search;
	});

	const open = (search: string) => goto(resolve(`/(app)/transactions?${search}`), { reset: false });
	const change = (changes: Partial<SearchValues>) => void open(searchOf({ ...values, ...changes }));

	function dayText(date: string): string {
		try {
			return formatShortDay(date);
		} catch {
			// As typed, when it isn't a real date. The message beside it says so.
			return date;
		}
	}
	const chips = $derived(
		list.view === 'todo'
			? []
			: describeFilters(
					values,
					{
						months: list.months,
						categories: data.categories,
						accounts: data.accounts,
						people: data.people
					},
					dayText
				)
	);
	const problems = $derived(
		list.view === 'search' ? Object.values(list.errors).filter(Boolean) : []
	);

	let text = $derived(values.q);

	function edit(id: number) {
		const row = data.rows.find((r) => r.id === id);
		if (!row) return;
		panel.edit({
			kind: 'edit',
			id,
			about: `${row.description}, ${formatCents(Math.abs(row.amountCents))} on ${row.day}`,
			initial: savedTransactionValues(row),
			accounts: data.accounts,
			categories: data.categories,
			suggestions: data.suggestions
		});
	}

	// An address can ask for one, as a link opened in a new tab does
	onMount(() => {
		if (data.editingId !== null) edit(data.editingId);
	});

	/** The one being edited, or else the one just saved or asked about. */
	const markedId = $derived(
		panel.form?.kind === 'edit'
			? panel.form.id
			: (panel.savedId ?? (Number(/^#t(\d+)$/.exec(page.url.hash)?.[1]) || null))
	);

	const viewClass =
		'flex min-h-8 items-center rounded-md px-3 text-sm font-medium aria-[current]:bg-white aria-[current]:shadow-sm dark:aria-[current]:bg-stone-950';
</script>

<div class="-mt-2 flex items-start gap-3">
	<nav
		aria-label="Transactions"
		class="flex shrink-0 rounded-lg bg-stone-200 p-0.5 dark:bg-stone-800"
	>
		<a
			href={resolve(`/(app)/transactions?${allSearch}`)}
			data-sveltekit-reset="false"
			aria-current={list.view === 'todo' ? undefined : 'page'}
			class={viewClass}
		>
			All
		</a>
		<a
			href={resolve('/(app)/transactions?view=todo')}
			data-sveltekit-reset="false"
			aria-current={list.view === 'todo' ? 'page' : undefined}
			class={viewClass}
		>
			To-Do
			{#if toDoCount > 0}
				<span
					class="ml-1.5 min-w-5 rounded-full bg-emerald-800 px-1.5 text-center text-xs leading-5 text-white tabular-nums"
				>
					<span aria-hidden="true">{toDoCount}</span>
					<span class="sr-only">{toDoCount} open</span>
				</span>
			{/if}
		</a>
	</nav>
	{#if list.view !== 'todo'}
		<ul aria-label="Filters in use" class="flex min-w-0 flex-1 flex-wrap items-center gap-2 pt-0.5">
			{#each chips as { label, without } (label)}
				<li class="min-w-0">
					<a
						href={resolve(`/(app)/transactions?${searchOf(without)}`)}
						data-sveltekit-reset="false"
						aria-label="Remove filter: {label}"
						class="flex min-h-8 items-center gap-1.5 rounded-full border border-emerald-800/40 bg-emerald-50 pr-2 pl-3 text-sm text-emerald-900 hover:bg-emerald-100 dark:border-emerald-400/40 dark:bg-emerald-950 dark:text-emerald-200 dark:hover:bg-emerald-900"
					>
						<span class="max-w-72 truncate">{label}</span>
						<span aria-hidden="true">×</span>
					</a>
				</li>
			{/each}
			{#if chips.length > 1}
				<li>
					<a
						href={resolve(`/(app)/transactions?${searchOf({ ...NO_FILTERS, sort: values.sort })}`)}
						data-sveltekit-reset="false"
						class="inline-flex min-h-8 items-center px-1 text-sm font-medium text-emerald-800 hover:underline dark:text-emerald-400"
					>
						Clear all
					</a>
				</li>
			{/if}
		</ul>
		<form
			role="search"
			aria-label="Search transactions"
			class="ml-auto w-44 shrink-0 pt-0.5"
			onsubmit={(event) => {
				event.preventDefault();
				change({ q: text.trim() });
			}}
		>
			<input
				type="search"
				bind:value={text}
				aria-label="Description or notes"
				placeholder="Search…"
				enterkeyhint="search"
				autocomplete="off"
				class={compactInputClass}
			/>
		</form>
	{/if}
</div>

{#each problems as problem (problem)}
	<p role="alert" class="-mt-3 text-sm text-red-800 dark:text-red-300">{problem}</p>
{/each}

{#if list.view === 'todo' && data.waiting.length > 0}
	<div class="max-w-2xl">
		<ExpectedToDo waiting={data.waiting} onedit={(href: string) => void panel.add(href)} />
	</div>
{/if}

{#if data.rows.length > 0 || list.view !== 'todo'}
	<TransactionTable
		rows={data.rows}
		search={list.search}
		showAddedBy={data.showAddedBy}
		{markedId}
		onedit={edit}
		filtering={list.view === 'todo'
			? undefined
			: {
					values,
					errors: list.view === 'search' ? list.errors : {},
					months: list.months,
					accounts: data.accounts,
					categories: data.categories,
					people: data.people,
					onchange: change
				}}
	/>
{:else if data.waiting.length === 0}
	<p class="text-stone-600 dark:text-stone-400">
		Nothing to do. Transactions marked pending appear here, and so do Reimbursable expenses until
		they are ticked as reimbursed.
	</p>
{/if}

{#if list.view !== 'todo'}
	<!-- Stays at the bottom of the window, however long the list is -->
	<div
		class="sticky bottom-0 z-4 -mx-4 -mt-3 -mb-10 flex min-h-12 flex-wrap items-center gap-x-5 gap-y-1 border-t border-stone-200 bg-stone-50 px-4 py-2 text-sm tabular-nums dark:border-stone-800 dark:bg-stone-950"
	>
		<p class="font-medium">
			{list.total === 0
				? 'No transactions match.'
				: `${list.total} ${list.total === 1 ? 'transaction' : 'transactions'}`}
		</p>
		{#if list.total > 0}
			<p title="Moves between your accounts aren't counted.">
				In {formatCents(list.totals.inCents)} · Out {formatCents(list.totals.outCents)}
			</p>
			{#if data.rows.length < list.total && list.view === 'search' && list.moreSearch}
				<p class="text-stone-600 dark:text-stone-400">{data.rows.length} shown</p>
				<a
					href={resolve(`/(app)/transactions?${list.moreSearch}`)}
					data-sveltekit-reset="false"
					class={compactButtonClass}
				>
					Show more
				</a>
			{/if}
			<!-- Not `download`, which would save the sign-in page as the file once a session has ended -->
			<a
				href={resolve(`/export/transactions?${searchOf(values)}`)}
				data-sveltekit-reload
				class="{compactButtonClass} ml-auto"
			>
				Export CSV
			</a>
		{/if}
	</div>
{/if}
