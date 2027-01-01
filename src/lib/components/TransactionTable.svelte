<script lang="ts">
	import { resolve } from '$app/paths';
	import { formatDay, formatShortDay } from '#lib/domain/dates.ts';
	import { formatCents } from '#lib/domain/money.ts';
	import { canBeReimbursed, moneyDirection } from '#lib/domain/transactions.ts';
	import type { Account, AccountType, Category, CategoryKind } from '#lib/domain/types.ts';
	import { FLAG_FILTERS, type SearchValues, type Sort } from '#lib/transaction-search.ts';
	import ChoiceList from './ChoiceList.svelte';
	import ColumnMenu from './ColumnMenu.svelte';
	import Field from './Field.svelte';
	import FlagCheckbox from './FlagCheckbox.svelte';
	import { isPlainClick } from './side-panel.svelte.ts';
	import { compactButtonClass, compactInputClass } from './styles.ts';

	interface Row {
		id: number;
		date: string;
		amountCents: number;
		description: string;
		notes: string | null;
		reimbursed: boolean;
		pending: boolean;
		categoryName: string;
		kind: CategoryKind;
		countsTowardTotals: boolean;
		accountName: string;
		accountType: AccountType;
		toAccountName: string | null;
		addedBy: string;
	}

	interface Props {
		rows: Row[];
		/** The address of this list, for the links that edit a transaction. */
		search: string;
		showAddedBy: boolean;
		/** The one being edited or just saved. */
		markedId: number | null;
		onedit: (id: number) => void;
		/** Left out in To-Do, which has no filters, and ticks to change in place of its flags. */
		filtering?: {
			values: SearchValues;
			errors: { from?: string; to?: string; min?: string; max?: string };
			months: { value: string; label: string }[];
			accounts: (Account & { name: string; active: boolean })[];
			categories: Category[];
			people: { id: number; name: string }[];
			onchange: (changes: Partial<SearchValues>) => void;
		};
	}

	let { rows, search, showAddedBy, markedId, onedit, filtering }: Props = $props();

	type Column =
		'date' | 'amount' | 'description' | 'category' | 'account' | 'flags' | 'notes' | 'by';

	interface Heading {
		label: string;
		/** Dates and amounts get what they need in full. The others share the rest, and can be cut off. */
		width: string;
		sorts: { sort: Sort; label: string }[];
		fields: (keyof SearchValues)[];
	}

	const AZ = (sort: Sort, reversed: Sort) => [
		{ sort, label: 'Sort A to Z' },
		{ sort: reversed, label: 'Sort Z to A' }
	];

	// The last ones go when the side panel leaves no room for them. Flags then show under the
	// description, and the filters in use are always listed above the table.
	const ROOMY = 'hidden @min-[44rem]:table-cell';
	const HEADINGS: Record<Column, Heading> = {
		date: {
			label: 'Date',
			width: 'w-27',
			sorts: [
				{ sort: 'newest', label: 'Newest first' },
				{ sort: 'oldest', label: 'Oldest first' }
			],
			fields: ['month', 'from', 'to']
		},
		amount: {
			label: 'Amount',
			width: 'w-24 @5xl:w-29',
			sorts: [
				{ sort: 'largest', label: 'Largest first' },
				{ sort: 'smallest', label: 'Smallest first' }
			],
			fields: ['min', 'max']
		},
		// Takes whatever is left
		description: {
			label: 'Description',
			width: '',
			sorts: AZ('description', 'description-z'),
			fields: ['description']
		},
		category: {
			label: 'Category',
			width: 'w-[19%] @min-[44rem]:w-[12%] @5xl:w-[13%]',
			sorts: AZ('category', 'category-z'),
			fields: ['category']
		},
		account: {
			label: 'Account',
			width: 'w-[19%] @min-[44rem]:w-[12%] @5xl:w-[16%]',
			sorts: AZ('account', 'account-z'),
			fields: ['account']
		},
		flags: {
			label: 'Flags',
			width: '@min-[44rem]:w-[10.5%]',
			sorts: [
				{ sort: 'flags', label: 'Flagged first' },
				{ sort: 'flags-last', label: 'Flagged last' }
			],
			fields: ['flags', 'pending', 'reimbursed']
		},
		notes: {
			label: 'Notes',
			width: '@min-[44rem]:w-[10.5%] @5xl:w-[14%]',
			sorts: AZ('notes', 'notes-z'),
			fields: ['notes']
		},
		by: {
			label: 'Added by',
			width: '@min-[44rem]:w-24',
			sorts: AZ('by', 'by-z'),
			fields: ['by']
		}
	};
	const isToDo = $derived(!filtering);
	const columns = $derived(
		(Object.keys(HEADINGS) as Column[]).filter(
			(column) => (column !== 'by' || showAddedBy) && (column !== 'notes' || !isToDo)
		)
	);
	/** To-Do's ticks are what it is for, so they never go, and they need more room than words. */
	function widthOf(column: Column): string {
		if (isToDo && column === 'flags') return 'w-36';
		const isExtra = column === 'flags' || column === 'notes' || column === 'by';
		return `${HEADINGS[column].width} ${isExtra ? ROOMY : ''}`;
	}

	let openColumn = $state<Column | null>(null);

	const isFiltered = (column: Column) =>
		filtering !== undefined &&
		HEADINGS[column].fields.some((field) => {
			const value = filtering.values[field];
			return value !== '' && value !== 'all';
		});
	const ariaSort = (column: Column) => {
		const at = HEADINGS[column].sorts.findIndex(({ sort }) => sort === filtering?.values.sort);
		// The dates and amounts start with the largest, and the words with A
		const isDescending = (column === 'date' || column === 'amount') === (at === 0);
		return at < 0 ? undefined : isDescending ? 'descending' : 'ascending';
	};

	/** Applies what was typed in a menu's fields, and nothing else. */
	function applyFields(event: SubmitEvent, also: Partial<SearchValues> = {}) {
		event.preventDefault();
		const typed = new FormData(event.currentTarget as HTMLFormElement);
		filtering?.onchange({ ...also, ...(Object.fromEntries(typed) as Partial<SearchValues>) });
	}

	const nameOf = ({ name, active }: { name: string; active: boolean }) =>
		`${name}${active ? '' : ' (archived)'}`;

	function amountText(row: Row): string {
		const sign = { '1': '+', '-1': '−', '0': '' }[String(moneyDirection(row))];
		return `${sign}${formatCents(Math.abs(row.amountCents))}`;
	}
	const accountText = (row: Row) =>
		row.toAccountName ? `${row.accountName} → ${row.toAccountName}` : row.accountName;
	const isOwed = (row: Row) => !row.reimbursed && canBeReimbursed(row, row.amountCents);
	const flagsOf = (row: Row) => [
		...(row.pending && !isToDo ? [FLAG_FILTERS.pending] : []),
		...(isOwed(row) && !isToDo ? [FLAG_FILTERS.owed] : []),
		...(row.reimbursed ? [FLAG_FILTERS.reimbursed] : []),
		...(row.amountCents < 0 ? [FLAG_FILTERS.back] : [])
	];

	/** The whole row opens it, and its link is there for the keyboard and for new tabs. */
	function openRow(event: MouseEvent, id: number) {
		if ((event.target as Element).closest('a, button, input, label')) return;
		// Selecting text to copy it isn't a click
		if (getSelection()?.toString()) return;
		onedit(id);
	}

	const cellClass = 'truncate border-b border-stone-200 px-2 py-2 dark:border-stone-800';
</script>

{#snippet flagTags(row: Row)}
	{#each flagsOf(row) as flag (flag)}
		<span
			title={flag}
			class="inline-block max-w-full truncate rounded border border-stone-300 px-1 align-middle text-xs leading-5 dark:border-stone-700"
		>
			{flag}
		</span>
	{/each}
{/snippet}

{#snippet field(
	label: string,
	name: 'from' | 'to' | 'min' | 'max' | 'description' | 'notes',
	type = 'text'
)}
	<Field {label} error={filtering?.errors[name as 'from']}>
		{#snippet control(attributes)}
			<input
				{...attributes}
				{name}
				{type}
				value={filtering?.values[name]}
				inputmode={name === 'min' || name === 'max' ? 'decimal' : undefined}
				autocomplete="off"
				class={compactInputClass}
			/>
		{/snippet}
	</Field>
{/snippet}

{#snippet filtersOf(column: Column)}
	{#if filtering}
		{const { values, months, accounts, categories, people, onchange } = $derived(filtering)}
		{#if column === 'date'}
			<Field label="Month">
				{#snippet control(attributes)}
					<select
						{...attributes}
						value={values.month}
						onchange={(event) => onchange({ month: event.currentTarget.value, from: '', to: '' })}
						class={compactInputClass}
					>
						{#each months as { value, label } (value)}<option {value}>{label}</option>{/each}
					</select>
				{/snippet}
			</Field>
			<!-- A range replaces the month, as it does in Search -->
			<form class="flex flex-col gap-3" onsubmit={(event) => applyFields(event, { month: 'all' })}>
				{@render field('From date', 'from', 'date')}
				{@render field('To date', 'to', 'date')}
				<button class={compactButtonClass}>Apply dates</button>
			</form>
		{:else if column === 'amount'}
			<form class="flex flex-col gap-3" onsubmit={applyFields}>
				<div class="grid grid-cols-2 gap-2">
					{@render field('Smallest', 'min')}
					{@render field('Largest', 'max')}
				</div>
				<button class={compactButtonClass}>Apply</button>
			</form>
		{:else if column === 'description' || column === 'notes'}
			<form class="flex flex-col gap-3" onsubmit={applyFields}>
				{@render field('Contains', column)}
				<button class={compactButtonClass}>Apply</button>
			</form>
		{:else if column === 'category'}
			<ChoiceList
				label="Categories"
				options={categories.map((c) => ({
					value: String(c.id),
					label: `${nameOf(c)}${c.kind === 'income' ? ' (income)' : ''}`
				}))}
				chosen={values.category}
				onchange={(category: string) => onchange({ category })}
			/>
		{:else if column === 'account'}
			<ChoiceList
				label="Accounts"
				options={accounts.map((a) => ({ value: String(a.id), label: nameOf(a) }))}
				chosen={values.account}
				onchange={(account: string) => onchange({ account })}
			/>
		{:else if column === 'flags'}
			<!-- The phone's Search has its own two fields for these, which this replaces -->
			<ChoiceList
				label="Flags"
				options={Object.entries(FLAG_FILTERS).map(([value, label]) => ({ value, label }))}
				chosen={values.flags}
				onchange={(flags: string) => onchange({ flags, pending: '', reimbursed: '' })}
			/>
		{:else}
			<ChoiceList
				label="People"
				options={people.map((p) => ({ value: String(p.id), label: p.name }))}
				chosen={values.by}
				onchange={(by: string) => onchange({ by })}
			/>
		{/if}
	{/if}
{/snippet}

<div class="@container">
	<table
		class="w-full table-fixed border-separate border-spacing-0 rounded-xl border border-stone-200 bg-white text-sm dark:border-stone-800 dark:bg-stone-900"
	>
		<caption class="sr-only">Transactions</caption>
		<thead>
			<tr>
				{#each columns as column, i (column)}
					{const { label, sorts } = $derived(HEADINGS[column])}
					<!-- The headings stay in view, under the app's header. The open one goes over the rest. -->
					<th
						scope="col"
						aria-sort={ariaSort(column)}
						class={[
							'sticky top-[calc(3.25rem+env(safe-area-inset-top))] border-b border-stone-300 bg-stone-100 text-left text-xs first:rounded-tl-xl last:rounded-tr-xl dark:border-stone-700 dark:bg-stone-800',
							openColumn === column ? 'z-6' : 'z-5',
							filtering ? 'p-0.5' : 'px-2 py-2.5 font-semibold',
							column === 'amount' && 'text-right',
							widthOf(column)
						]}
					>
						{#if filtering}
							<ColumnMenu
								{label}
								{sorts}
								sort={filtering.values.sort}
								isFiltered={isFiltered(column)}
								isLast={i >= 3}
								isRight={column === 'amount'}
								onsort={(sort: Sort) => filtering.onchange({ sort })}
								bind:isOpen={
									() => openColumn === column,
									(isOpen) => {
										if (isOpen) openColumn = column;
										else if (openColumn === column) openColumn = null;
									}
								}
							>
								{#snippet filters()}{@render filtersOf(column)}{/snippet}
							</ColumnMenu>
						{:else}
							{label}
						{/if}
					</th>
				{/each}
			</tr>
		</thead>
		<tbody>
			{#each rows as row (row.id)}
				<!-- The link in it does the same from the keyboard -->
				<tr
					id="t{row.id}"
					onclick={(event) => openRow(event, row.id)}
					class={[
						'cursor-pointer',
						markedId === row.id
							? 'bg-emerald-50 dark:bg-emerald-950'
							: 'hover:bg-stone-100 dark:hover:bg-stone-800'
					]}
				>
					{#each columns as column (column)}
						<td
							class={[
								cellClass,
								column === 'amount' && 'pr-4 text-right',
								widthOf(column).includes('hidden') && ROOMY
							]}
						>
							{#if column === 'date'}
								<span title={formatDay(row.date)}>{formatShortDay(row.date)}</span>
							{:else if column === 'amount'}
								<span
									class={[
										'font-medium tabular-nums',
										moneyDirection(row) > 0 && 'text-emerald-800 dark:text-emerald-400'
									]}
								>
									{amountText(row)}
								</span>
							{:else if column === 'description'}
								<a
									href={resolve(`/(app)/transactions?${search}&edit=${row.id}`)}
									title={row.description}
									onclick={(event) => {
										if (!isPlainClick(event)) return;
										event.preventDefault();
										onedit(row.id);
									}}
									class="font-medium focus-visible:-outline-offset-2"
								>
									{row.description}
								</a>
								{#if !isToDo && flagsOf(row).length > 0}
									<span class="ml-1 @min-[44rem]:hidden">{@render flagTags(row)}</span>
								{/if}
							{:else if column === 'category'}
								{const text = $derived(
									`${row.categoryName}${row.kind === 'income' ? ' (income)' : ''}`
								)}
								<span title={text}>{text}</span>
							{:else if column === 'account'}
								<span title={accountText(row)}>{accountText(row)}</span>
							{:else if column === 'flags'}
								{@render flagTags(row)}
								{#if isToDo}
									{#if row.pending}
										<FlagCheckbox
											isCompact
											action="?{search}&/flag"
											id={row.id}
											flag="pending"
											label="Pending"
											description={row.description}
											checked
										/>
									{/if}
									{#if isOwed(row)}
										<FlagCheckbox
											isCompact
											action="?{search}&/flag"
											id={row.id}
											flag="reimbursed"
											label="Reimbursed"
											description={row.description}
											checked={false}
										/>
									{/if}
								{/if}
							{:else if column === 'notes'}
								<span title={row.notes}>{row.notes ?? ''}</span>
							{:else}
								<span title={row.addedBy}>{row.addedBy}</span>
							{/if}
						</td>
					{/each}
				</tr>
			{/each}
		</tbody>
	</table>
</div>
