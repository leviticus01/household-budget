<script lang="ts">
	import { enhance, type SubmitFunction } from '$app/forms';
	import { resolve } from '$app/paths';
	import { fromAction } from 'svelte/attachments';
	import { formatDay } from '#lib/domain/dates.ts';
	import { formatCents } from '#lib/domain/money.ts';
	import { moneyDirection } from '#lib/domain/transactions.ts';
	import type { AccountType, CategoryKind } from '#lib/domain/types.ts';
	import { isPlainClick } from './side-panel.svelte.ts';
	import { alertClass, cardClass, primaryButtonClass, secondaryButtonClass } from './styles.ts';

	// The expected transactions that are due, each to be entered or discarded

	interface Props {
		waiting: {
			expectedId: number;
			date: string;
			description: string;
			amountCents: number;
			categoryName: string;
			kind: CategoryKind;
			accountName: string;
			accountType: AccountType;
			toAccountName: string | null;
		}[];
		/** On desktop, Edit opens the side panel instead of a page. */
		onedit?: (href: string) => void;
	}

	let { waiting, onedit }: Props = $props();
	const uid = $props.id();

	let submitting = $state(false);
	let problem = $state('');

	type Fields = Record<string, unknown> | undefined;
	const submit: SubmitFunction<Fields, Fields> = ({ cancel }) => {
		// A second tap must not act on it twice
		if (submitting) return cancel();
		submitting = true;
		problem = '';
		return async ({ result, update }) => {
			submitting = false;
			if (result.type === 'error') {
				problem = 'This may not have worked. Check your connection, then reload the page.';
				return;
			}
			await update({ reset: false, refreshAll: true, navigate: false });
		};
	};

	function amountText(item: Props['waiting'][number]): string {
		const sign = { '1': '+', '-1': '−', '0': '' }[String(moneyDirection(item))];
		return `${sign}${formatCents(item.amountCents)}`;
	}
</script>

{#if problem}<p role="alert" class={alertClass}>{problem}</p>{/if}

<section aria-labelledby={uid}>
	<h2 id={uid} class="mb-2 text-lg font-medium">Expected</h2>
	<ul class="{cardClass} divide-y divide-stone-200 overflow-hidden dark:divide-stone-800">
		{#each waiting as item (`${item.expectedId} ${item.date}`)}
			{const key = $derived(`${uid}-${item.expectedId}-${item.date}`)}
			<li class="px-4 py-3">
				<div class="flex items-start gap-3">
					<div class="min-w-0 flex-1">
						<h3 id={key} class="font-medium wrap-anywhere">{item.description}</h3>
						<p id="{key}-due" class="text-sm text-stone-600 dark:text-stone-400">
							Due {formatDay(item.date)}
						</p>
						<p class="text-sm text-stone-600 dark:text-stone-400">
							{item.categoryName}{item.kind === 'income' ? ' (income)' : ''} · {item.toAccountName
								? `${item.accountName} → ${item.toAccountName}`
								: item.accountName}
						</p>
					</div>
					<p
						class={[
							'shrink-0 font-medium tabular-nums',
							moneyDirection(item) > 0 && 'text-emerald-800 dark:text-emerald-400'
						]}
					>
						{amountText(item)}
					</p>
				</div>
				<div class="mt-3 flex gap-2">
					<form
						method="POST"
						action="?view=todo&/createExpected"
						class="flex flex-1"
						{@attach fromAction(enhance, () => submit)}
					>
						<input type="hidden" name="id" value={item.expectedId} />
						<input type="hidden" name="date" value={item.date} />
						<button
							disabled={submitting}
							aria-describedby="{key} {key}-due"
							class="{primaryButtonClass} flex-1"
						>
							Create
						</button>
					</form>
					<a
						href={resolve(`/(app)/transactions/new?expected=${item.expectedId}&due=${item.date}`)}
						onclick={(event) => {
							if (!onedit || !isPlainClick(event)) return;
							event.preventDefault();
							onedit(event.currentTarget.getAttribute('href')!);
						}}
						aria-describedby="{key} {key}-due"
						class={secondaryButtonClass}
					>
						Edit
					</a>
					<form
						method="POST"
						action="?view=todo&/discardExpected"
						{@attach fromAction(enhance, () => submit)}
					>
						<input type="hidden" name="id" value={item.expectedId} />
						<input type="hidden" name="date" value={item.date} />
						<button
							disabled={submitting}
							aria-describedby="{key} {key}-due"
							class={secondaryButtonClass}
						>
							Discard
						</button>
					</form>
				</div>
			</li>
		{/each}
	</ul>
</section>
