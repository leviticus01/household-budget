<script lang="ts">
	import { enhance, type SubmitFunction } from '$app/forms';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { fromAction } from 'svelte/attachments';
	import ExpectedToDo from '#lib/components/ExpectedToDo.svelte';
	import ConfirmAction from '#lib/components/ConfirmAction.svelte';
	import FlagCheckbox from '#lib/components/FlagCheckbox.svelte';
	import Notice from '#lib/components/Notice.svelte';
	import RepaidOffer from '#lib/components/RepaidOffer.svelte';
	import { cardClass, primaryButtonClass, secondaryButtonClass } from '#lib/components/styles.ts';
	import TransactionFilters from '#lib/components/TransactionFilters.svelte';
	import TransactionForm from '#lib/components/TransactionForm.svelte';
	import TransactionViews from '#lib/components/TransactionViews.svelte';
	import { formatCents } from '#lib/domain/money.ts';
	import { canBeReimbursed, moneyDirection } from '#lib/domain/transactions.ts';
	import { pageTitle } from '#lib/page-title.ts';
	import { savedTransactionValues } from '#lib/transaction-form.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const list = $derived(data.list);

	type Fields = Record<string, unknown> | undefined;
	let undoProblem = $state('');
	/** Puts a tick back without losing the place in the list. */
	const undo: SubmitFunction<Fields, Fields> = () => {
		undoProblem = '';
		return async ({ result, update }) => {
			if (result.type === 'error') {
				undoProblem = 'Not undone. Check your connection, then try again.';
				return;
			}
			await update({ reset: false, refreshAll: true, navigate: false });
		};
	};

	type Row = PageProps['data']['rows'][number];

	/** The transaction just added, when the page asks something about it. */
	const askedId = $derived(
		page.url.searchParams.get('match') ?? page.url.searchParams.get('repaid')
	);

	// A failed save comes back here without `edit` in the address when JavaScript is off
	const editingId = $derived(form?.failed?.id ?? data.editingId);

	const days = $derived.by(() => {
		const groups: { day: string; rows: Row[] }[] = [];
		for (const row of data.rows) {
			const last = groups.at(-1);
			if (last?.day === row.day) last.rows.push(row);
			else groups.push({ day: row.day, rows: [row] });
		}
		return groups;
	});

	function amountText(row: Row): string {
		const sign = { '1': '+', '-1': '−', '0': '' }[String(moneyDirection(row))];
		return `${sign}${formatCents(Math.abs(row.amountCents))}`;
	}

	const accountText = (row: Row) =>
		row.toAccountName ? `${row.accountName} → ${row.toAccountName}` : row.accountName;

	const failedValues = (row: Row) => (form?.failed?.id === row.id ? form.failed.values : null);
</script>

<svelte:head>
	<title>{pageTitle('Transactions')}</title>
</svelte:head>

<h1 class="text-2xl font-semibold tracking-tight sm:text-3xl">Transactions</h1>

<Notice result={form} />

{#if data.match}
	<section aria-labelledby="match" class="{cardClass} p-4">
		<h2 id="match" class="font-medium wrap-anywhere">
			Is this your expected “{data.match.description}”?
		</h2>
		<p class="text-sm text-stone-600 dark:text-stone-400">
			{formatCents(data.match.amountCents)}, due {data.match.day}
		</p>
		<div class="mt-3 flex gap-3">
			<form
				method="POST"
				action="?{list.search}&/match"
				class="flex flex-1"
				{@attach fromAction(enhance)}
			>
				<input type="hidden" name="transactionId" value={data.match.transactionId} />
				<input type="hidden" name="id" value={data.match.expectedId} />
				<input type="hidden" name="date" value={data.match.date} />
				<button class="{primaryButtonClass} flex-1">Yes, mark it as entered</button>
			</form>
			<a
				href={resolve(`/(app)/transactions?${list.search}`)}
				data-sveltekit-reset="false"
				data-sveltekit-replacestate
				class={secondaryButtonClass}
			>
				No
			</a>
		</div>
	</section>
{/if}

{#if data.repaid.length > 0}
	<RepaidOffer expenses={data.repaid} search={list.search} />
{/if}

<TransactionViews view={list.view} toDoCount={data.waiting.length + data.toDoTransactions} />

{#if list.view === 'search'}
	<TransactionFilters
		applied={list.filters}
		errors={list.errors}
		isFiltered={list.isFiltered}
		months={list.months}
		accounts={data.accounts}
		categories={data.categories}
	/>
{/if}

{#if list.view === 'todo' && data.waiting.length > 0}
	<ExpectedToDo waiting={data.waiting} />
	{#if list.total > 0}<h2 class="-mb-3 text-lg font-medium">Transactions</h2>{/if}
{/if}

{#if list.view === 'todo' && list.total === 0 && data.waiting.length > 0}
	<!-- Nothing else to do -->
{:else if list.view === 'todo' && list.total === 0}
	<p class="text-stone-600 dark:text-stone-400">
		Nothing to do. Transactions marked pending appear here, and so do Reimbursable expenses until
		they are ticked as reimbursed.
	</p>
{:else}
	<div
		class="-mb-3 flex items-center justify-between gap-3 text-sm text-stone-600 dark:text-stone-400"
	>
		<p>
			{#if list.total === 0 && list.view === 'search'}
				No transactions match.
			{:else}
				{list.total === 0 ? 'No' : list.total}
				{list.total === 1 ? 'transaction' : 'transactions'}{list.view === 'recent'
					? ` since ${list.since}`
					: ''}
			{/if}
		</p>
		{#if list.view === 'search' && list.total > 0}
			<!-- Not `download`, which would save the sign-in page as the file once a session has ended -->
			<a
				href={resolve(`/export/transactions?${list.search}`)}
				data-sveltekit-reload
				class={secondaryButtonClass}
			>
				Export CSV
			</a>
		{/if}
	</div>
{/if}

{#each days as { day, rows } (day)}
	<section aria-labelledby="day-{rows[0].date}">
		<h2 id="day-{rows[0].date}" class="mb-2 text-sm font-medium text-stone-600 dark:text-stone-400">
			{day}
		</h2>
		<ul class="{cardClass} divide-y divide-stone-200 overflow-hidden dark:divide-stone-800">
			{#each rows as row (row.id)}
				{const editing = $derived(row.id === editingId)}
				<li
					id="t{row.id}"
					class={[
						// Marks the one just added. `target:` covers pages loaded without JavaScript.
						'target:bg-emerald-50 dark:target:bg-emerald-950',
						(page.url.hash === `#t${row.id}` || askedId === String(row.id)) &&
							'bg-emerald-50 dark:bg-emerald-950'
					]}
				>
					<a
						href={resolve(`/(app)/transactions?${list.search}${editing ? '' : `&edit=${row.id}`}`)}
						data-sveltekit-reset="false"
						aria-expanded={editing}
						class="flex min-h-11 items-start gap-3 px-4 py-3 hover:bg-stone-100 dark:hover:bg-stone-800"
					>
						<span class="min-w-0 flex-1">
							<span class="block font-medium wrap-anywhere">{row.description}</span>
							<span class="block text-sm text-stone-600 dark:text-stone-400">
								<!-- The margin is here so that a tag on its own line isn't indented -->
								<span class="mr-1">
									{row.categoryName}{row.kind === 'income' ? ' (income)' : ''} · {accountText(row)}
								</span>
								{#if data.showAddedBy}
									<span
										class="inline-block rounded-md border border-stone-300 px-1.5 text-xs leading-5 wrap-anywhere dark:border-stone-700"
									>
										<span class="sr-only">Added by</span>
										{row.addedBy}
									</span>
								{/if}
							</span>
							{#if row.notes}
								<span class="block text-sm wrap-anywhere text-stone-600 dark:text-stone-400">
									{row.notes}
								</span>
							{/if}
						</span>
						<span class="shrink-0 text-right">
							<span
								class={[
									'block font-medium tabular-nums',
									moneyDirection(row) > 0 && 'text-emerald-800 dark:text-emerald-400'
								]}
							>
								{amountText(row)}
							</span>
							{#if row.amountCents < 0}
								<span class="block text-sm text-stone-600 dark:text-stone-400">Money back</span>
							{/if}
							{#if row.pending && list.view !== 'todo'}
								<span class="block text-sm text-stone-600 dark:text-stone-400">Pending</span>
							{/if}
							{#if row.reimbursed}
								<span class="block text-sm text-stone-600 dark:text-stone-400">Reimbursed</span>
							{/if}
						</span>
					</a>
					{#if list.view === 'todo'}
						<div class="flex flex-wrap gap-x-6 px-4 pb-2">
							{#if row.pending}
								<FlagCheckbox
									action="?{list.search}&/flag"
									id={row.id}
									flag="pending"
									label="Pending"
									description={row.description}
									checked
								/>
							{/if}
							{#if !row.reimbursed && canBeReimbursed(row, row.amountCents)}
								<FlagCheckbox
									action="?{list.search}&/flag"
									id={row.id}
									flag="reimbursed"
									label="Reimbursed"
									description={row.description}
									checked={false}
								/>
							{/if}
						</div>
					{/if}
					{#if editing}
						<div class="border-t border-stone-200 p-4 dark:border-stone-800">
							<TransactionForm
								action="?{list.search}&/update"
								transactionId={row.id}
								initial={failedValues(row) ?? savedTransactionValues(row)}
								errors={failedValues(row) ? form?.errors : undefined}
								accounts={data.accounts}
								categories={data.categories}
								suggestions={data.suggestions}
							>
								{#snippet buttons()}
									<a
										href={resolve(`/(app)/transactions?${list.search}`)}
										data-sveltekit-reset="false"
										class={secondaryButtonClass}
									>
										Cancel
									</a>
								{/snippet}
							</TransactionForm>
							<div class="mt-3 flex justify-end">
								<ConfirmAction
									action="?{list.search}&/delete"
									id={row.id}
									verb="Delete"
									question="Delete this transaction?"
									explanation="{row.description}, {formatCents(
										Math.abs(row.amountCents)
									)} on {day}. This can't be undone."
									isDestructive
								/>
							</div>
						</div>
					{/if}
				</li>
			{/each}
		</ul>
	</section>
{/each}

{#if list.view === 'search' && list.moreSearch}
	<a
		href={resolve(`/(app)/transactions?${list.moreSearch}`)}
		data-sveltekit-reset="false"
		class={secondaryButtonClass}
	>
		Show more
	</a>
{:else if list.view === 'recent' && list.earlier}
	<a
		href={resolve(`/(app)/transactions?${list.earlier.search}`)}
		data-sveltekit-reset="false"
		class={secondaryButtonClass}
	>
		Show {list.earlier.label}
	</a>
{/if}

{#if form?.done}
	<!-- Above the bottom bar, so it is in view however far down the list you are, and nothing moves -->
	<div
		class="pointer-events-none fixed inset-x-0 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-10 px-4 lg:bottom-6 lg:left-60"
	>
		<div
			class="pointer-events-auto mx-auto flex max-w-2xl items-center gap-3 rounded-xl bg-stone-900 py-1 pr-1 pl-4 text-white shadow-lg dark:bg-stone-100 dark:text-stone-900"
		>
			<p role="status" class="min-w-0 flex-1 py-2 wrap-anywhere">{undoProblem || form.done}</p>
			{#if form.undo}
				<form method="POST" action="?{list.search}&/flag" {@attach fromAction(enhance, () => undo)}>
					<input type="hidden" name="id" value={form.undo.id} />
					<input type="hidden" name="flag" value={form.undo.flag} />
					<input type="hidden" name="isUndo" value="on" />
					{#if form.undo.isOn}<input type="hidden" name="isOn" value="on" />{/if}
					<button class="min-h-11 rounded-lg px-3 font-semibold underline">Undo</button>
				</form>
			{:else if form.undoDiscard}
				<form
					method="POST"
					action="?{list.search}&/restoreExpected"
					{@attach fromAction(enhance, () => undo)}
				>
					<input type="hidden" name="id" value={form.undoDiscard.id} />
					<input type="hidden" name="date" value={form.undoDiscard.date} />
					<button class="min-h-11 rounded-lg px-3 font-semibold underline">Undo</button>
				</form>
			{/if}
		</div>
	</div>
	<!-- Lets the last transaction scroll clear of it -->
	<div class="h-12"></div>
{/if}
