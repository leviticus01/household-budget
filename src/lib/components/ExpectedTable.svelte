<script lang="ts">
	import { resolve } from '$app/paths';
	import { formatDay } from '#lib/domain/dates.ts';
	import { FREQUENCIES } from '#lib/domain/expected.ts';
	import { formatCents } from '#lib/domain/money.ts';
	import type { PageData } from '../../routes/(app)/menu/expected/$types.js';
	import { isPlainClick } from './side-panel.svelte.ts';

	type Item = PageData['expected'][number];

	interface Props {
		items: Item[];
		/** YYYY-MM-DD */
		today: string;
		/** The one open in the side panel. */
		markedId: number | null;
		onedit: (item: Item) => void;
	}

	let { items, today, markedId, onedit }: Props = $props();

	const groups = $derived(
		[
			{ title: 'Repeating', rows: items.filter((item) => item.nextDate !== null) },
			{ title: 'Finished', rows: items.filter((item) => item.nextDate === null) }
		].filter(({ rows }) => rows.length > 0)
	);

	/** The whole row opens it, and its link is there for the keyboard and for new tabs. */
	function openRow(event: MouseEvent, item: Item) {
		if ((event.target as Element).closest('a')) return;
		// Selecting text to copy it isn't a click
		if (getSelection()?.toString()) return;
		onedit(item);
	}

	const headClass = 'px-3 py-2 text-left font-semibold';
	const cellClass = 'px-3 py-2 align-top wrap-anywhere';
	/** These go when the side panel leaves no room for them. The form there has both. */
	const accountClass = 'hidden @min-[44rem]:table-cell';
	const lastDateClass = 'hidden @min-[56rem]:table-cell';
</script>

<div
	class="@container overflow-hidden rounded-xl border border-stone-200 bg-white dark:border-stone-800 dark:bg-stone-900"
>
	<table class="w-full text-sm">
		<caption class="sr-only">Expected transactions</caption>
		<thead class="bg-stone-100 text-xs dark:bg-stone-800">
			<tr>
				<th scope="col" class={headClass}>Next date</th>
				<th scope="col" class="{headClass} text-right!">Amount</th>
				<th scope="col" class={headClass}>Description</th>
				<th scope="col" class={headClass}>Repeats</th>
				<th scope="col" class={headClass}>Category</th>
				<th scope="col" class={[headClass, accountClass]}>Account</th>
				<th scope="col" class={[headClass, lastDateClass]}>Last date</th>
			</tr>
		</thead>
		{#each groups as { title, rows } (title)}
			<tbody>
				{#if title === 'Finished'}
					<tr class="border-t border-stone-200 dark:border-stone-800">
						<th scope="rowgroup" colspan="7" class="bg-stone-50 {headClass} dark:bg-stone-950/40">
							{title}
						</th>
					</tr>
				{/if}
				{#each rows as item (item.id)}
					<!-- The link in it does the same from the keyboard -->
					<tr
						id="expected-{item.id}"
						onclick={(event) => openRow(event, item)}
						class={[
							'cursor-pointer border-t border-stone-200 dark:border-stone-800',
							markedId === item.id
								? 'bg-emerald-50 dark:bg-emerald-950'
								: 'hover:bg-stone-100 dark:hover:bg-stone-800'
						]}
					>
						<td class="{cellClass} whitespace-nowrap">
							{#if item.nextDate}
								{formatDay(item.nextDate)}
								{#if item.nextDate <= today}
									<span
										class="ml-1 inline-block rounded border border-amber-700 px-1 text-xs leading-5 text-amber-900 dark:border-amber-500 dark:text-amber-200"
									>
										Waiting
									</span>
								{/if}
							{:else}
								Ended
							{/if}
						</td>
						<td class="{cellClass} text-right font-medium tabular-nums">
							{formatCents(item.amountCents)}
						</td>
						<td class={cellClass}>
							<a
								href={resolve(`/(app)/menu/expected?edit=${item.id}`)}
								onclick={(event) => {
									if (!isPlainClick(event)) return;
									event.preventDefault();
									onedit(item);
								}}
								class="font-medium"
							>
								{item.description}
							</a>
						</td>
						<td class={cellClass}>{FREQUENCIES[item.frequency]}</td>
						<td class={cellClass}>
							{item.categoryName}{item.kind === 'income' ? ' (income)' : ''}
						</td>
						<td class={[cellClass, accountClass]}>
							{item.toAccountName
								? `${item.accountName} → ${item.toAccountName}`
								: item.accountName}
						</td>
						<td class={[cellClass, lastDateClass, 'whitespace-nowrap']}>
							{item.endDate
								? formatDay(item.endDate)
								: item.nextDate
									? ''
									: formatDay(item.firstDate)}
						</td>
					</tr>
				{/each}
			</tbody>
		{/each}
	</table>
</div>
