<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { untrack } from 'svelte';
	import { fromAction } from 'svelte/attachments';
	import ConfirmAction from '#lib/components/ConfirmAction.svelte';
	import ExpectedForm from '#lib/components/ExpectedForm.svelte';
	import ExpectedTable from '#lib/components/ExpectedTable.svelte';
	import Notice from '#lib/components/Notice.svelte';
	import SavedSwitch from '#lib/components/SavedSwitch.svelte';
	import SettingsGroup from '#lib/components/SettingsGroup.svelte';
	import MenuHeading from '#lib/components/MenuHeading.svelte';
	import SettingsRow from '#lib/components/SettingsRow.svelte';
	import { isPlainClick, useSidePanel } from '#lib/components/side-panel.svelte.ts';
	import { useWideWindow } from '#lib/components/wide-window.svelte.ts';
	import { cardClass, primaryButtonClass, secondaryButtonClass } from '#lib/components/styles.ts';
	import { formatDay } from '#lib/domain/dates.ts';
	import { FREQUENCIES } from '#lib/domain/expected.ts';
	import { formatCents, toDollarsInput } from '#lib/domain/money.ts';
	import { pageTitle } from '#lib/page-title.ts';
	import type { ExpectedFormValues } from '#lib/settings-forms.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	type Item = PageProps['data']['expected'][number];

	const PAGE = resolve('/(app)/menu/expected');

	let showExpected = $state(untrack(() => data.preferences.showExpected));

	// A failed save comes back without `add` or `edit` in the address when JavaScript is off
	const isAdding = $derived(data.isAdding || form?.failed?.id === null);
	const editingId = $derived(form?.failed?.id ?? data.editingId);

	const groups = $derived(
		[
			{ title: 'Repeating', items: data.expected.filter((item) => item.nextDate !== null) },
			{ title: 'Finished', items: data.expected.filter((item) => item.nextDate === null) }
		].filter((group) => group.items.length > 0)
	);

	function detailsOf(item: Item): string[] {
		const accounts = item.toAccountName
			? `${item.accountName} → ${item.toAccountName}`
			: item.accountName;
		const repeats = item.nextDate
			? `${FREQUENCIES[item.frequency]}, ${item.nextDate <= data.today ? 'waiting since' : 'next'} ${formatDay(item.nextDate)}`
			: `Ended ${formatDay(item.endDate ?? item.firstDate)}`;
		return [
			repeats,
			`${item.categoryName}${item.kind === 'income' ? ' (income)' : ''} · ${accounts}`
		];
	}

	const BLANK: ExpectedFormValues = {
		amount: '',
		description: '',
		categoryId: '',
		accountId: '',
		toAccountId: '',
		frequency: 'monthly',
		nextDate: '',
		otherDay: '',
		endDate: ''
	};
	const saved = (item: Item): ExpectedFormValues => ({
		amount: toDollarsInput(item.amountCents),
		description: item.description,
		categoryId: String(item.categoryId),
		accountId: String(item.accountId),
		toAccountId: String(item.toAccountId ?? ''),
		frequency: item.frequency,
		nextDate: item.nextDate ?? '',
		otherDay: String(item.otherDay ?? ''),
		endDate: item.endDate ?? ''
	});

	const failedValues = (id: number | null) =>
		form?.failed && form.failed.id === id ? form.failed.values : null;

	// On desktop the form is in the side panel, beside a table
	const wide = useWideWindow();
	const panel = useSidePanel();

	const openInPanel = (item: Item | null) =>
		panel.edit({
			kind: 'expected',
			id: item?.id ?? null,
			initial: item ? saved(item) : BLANK,
			discarded: item?.discarded ?? [],
			accounts: data.accounts,
			categories: data.categories
		});

	// An address can ask for one, as a link opened in a new tab does. On a browser's first visit, the
	// window is only known to be wide after this page has started, so this waits for that.
	let hasOpened = false;
	$effect(() => {
		if (!wide.isWide || hasOpened) return;
		hasOpened = true;
		untrack(() => {
			const item = data.expected.find((e) => e.id === data.editingId);
			if (item || data.isAdding) openInPanel(item ?? null);
		});
	});
</script>

<svelte:head>
	<title>{pageTitle('Expected Transactions')}</title>
</svelte:head>

<MenuHeading title="Expected Transactions">
	{#if wide.isWide}
		<a
			href={resolve('/(app)/menu/expected?add=1')}
			onclick={(event) => {
				if (!isPlainClick(event)) return;
				event.preventDefault();
				openInPanel(null);
			}}
			class={primaryButtonClass}
		>
			Add an expected transaction
		</a>
	{/if}
</MenuHeading>
<Notice result={form} />

<section class="{cardClass} w-full max-w-2xl p-4">
	<SavedSwitch
		action="?/show"
		name="showExpected"
		label="Show expected transactions"
		help="In To-Do when they are due, and beside your real figures on Month, Year and Overview. This switch is only yours. The list below is shared."
		buttonText="Save"
		bind:checked={showExpected}
	/>
</section>

{#if data.expected.length === 0 && (wide.isWide || !isAdding)}
	<p class="text-stone-600 dark:text-stone-400">
		Nothing yet. Add what repeats, such as rent, subscriptions, insurance and paychecks.
	</p>
{/if}

{#if wide.isWide}
	{#if data.expected.length > 0}
		<ExpectedTable
			items={data.expected}
			today={data.today}
			markedId={panel.form?.kind === 'expected' ? panel.form.id : null}
			onedit={openInPanel}
		/>
	{/if}
{:else}
	{#if isAdding}
		<section aria-labelledby="add" class="{cardClass} p-4">
			<h2 id="add" class="mb-4 text-lg font-medium">Add an expected transaction</h2>
			<ExpectedForm
				action="?/create"
				cancelHref={PAGE}
				initial={failedValues(null) ?? BLANK}
				errors={failedValues(null) ? form?.errors : undefined}
				accounts={data.accounts}
				categories={data.categories}
			/>
		</section>
	{:else}
		<a href={resolve('/(app)/menu/expected?add=1')} class={primaryButtonClass}>
			Add an expected transaction
		</a>
	{/if}

	{#each groups as { title, items } (title)}
		<SettingsGroup {title}>
			{#each items as item (item.id)}
				{const isOpen = $derived(item.id === editingId)}
				<SettingsRow
					id="expected-{item.id}"
					name={item.description}
					value={formatCents(item.amountCents)}
					details={detailsOf(item)}
					href={isOpen ? PAGE : `${PAGE}?edit=${item.id}`}
					{isOpen}
				>
					<ExpectedForm
						action="?/update"
						cancelHref={PAGE}
						expectedId={item.id}
						initial={failedValues(item.id) ?? saved(item)}
						errors={failedValues(item.id) ? form?.errors : undefined}
						accounts={data.accounts}
						categories={data.categories}
					/>
					{#if item.discarded.length > 0}
						<div>
							<h3 class="text-sm font-medium">Discarded lately</h3>
							<ul>
								{#each item.discarded as date (date)}
									<li class="flex items-center justify-between gap-3 py-1">
										{formatDay(date)}
										<form method="POST" action="?/restore" {@attach fromAction(enhance)}>
											<input type="hidden" name="id" value={item.id} />
											<input type="hidden" name="date" value={date} />
											<button aria-label="Put back {formatDay(date)}" class={secondaryButtonClass}>
												Put back
											</button>
										</form>
									</li>
								{/each}
							</ul>
						</div>
					{/if}
					<div class="flex justify-end">
						<ConfirmAction
							action="?/delete"
							id={item.id}
							verb="Delete"
							question="Delete {item.description}?"
							explanation="It will no longer be expected. Transactions already entered stay."
							isDestructive
						/>
					</div>
				</SettingsRow>
			{/each}
		</SettingsGroup>
	{/each}
{/if}
