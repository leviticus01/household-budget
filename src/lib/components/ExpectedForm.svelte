<script lang="ts">
	import { enhance } from '$app/forms';
	import { untrack } from 'svelte';
	import { fromAction } from 'svelte/attachments';
	import { FREQUENCIES } from '#lib/domain/expected.ts';
	import { canMoveBetween, canUseAccount, movesMoney } from '#lib/domain/transactions.ts';
	import type { Account, Category } from '#lib/domain/types.ts';
	import type { ExpectedFormValues } from '#lib/settings-forms.ts';
	import AccountOptions from './AccountOptions.svelte';
	import CategoryOptions from './CategoryOptions.svelte';
	import Field from './Field.svelte';
	import { FormSave, type InPlace } from './form-save.svelte.ts';
	import { alertClass, inputClass, primaryButtonClass, secondaryButtonClass } from './styles.ts';

	interface Props {
		action: string;
		/** Where Cancel goes, on a page. */
		cancelHref?: string;
		/** The one being edited, or undefined when adding one. */
		expectedId?: number;
		initial: ExpectedFormValues;
		errors?: Partial<Record<Exclude<keyof ExpectedFormValues, 'amount'> | 'amountCents', string>>;
		/** Only the ones in use. */
		accounts: (Account & { name: string; active: boolean })[];
		categories: Category[];
		/** In the desktop's side panel: what to do with the result, and when it is cancelled. */
		inPlace?: InPlace;
		oncancel?: () => void;
		/** Whether anything differs from how the form started. */
		isDirty?: boolean;
	}

	let {
		action,
		cancelHref = '',
		expectedId,
		initial,
		errors,
		accounts,
		categories,
		inPlace,
		oncancel,
		isDirty = $bindable(false)
	}: Props = $props();

	// The form keeps its own copy of the values, so a failed save or a refresh never undoes typing
	const start = untrack(() => initial);
	let amount = $state(start.amount);
	let description = $state(start.description);
	let nextDate = $state(start.nextDate);
	let otherDay = $state(start.otherDay);
	let endDate = $state(start.endDate);
	// These start undefined to keep a choice made before Svelte starts; see TransactionForm
	let categoryId = $state<string>();
	let accountId = $state<string>();
	let toAccountId = $state<string>();
	let frequency = $state<string>();

	const category = $derived(
		categories.find((c) => String(c.id) === (categoryId ?? start.categoryId))
	);
	const kind = $derived(category?.kind ?? 'expense');
	const isMove = $derived(movesMoney(kind));
	const isTwice = $derived((frequency ?? start.frequency) === 'twice_monthly');
	const accountChoices = $derived(accounts.filter((a) => canUseAccount(kind, a.type)));
	const from = $derived(accounts.find((a) => String(a.id) === (accountId ?? start.accountId)));
	const to = $derived(accounts.find((a) => String(a.id) === (toAccountId ?? start.toAccountId)));

	// Changing the category or an account can rule out what was chosen before
	$effect(() => {
		if (from && !canUseAccount(kind, from.type)) accountId = '';
		if (isMove && from && to && !canMoveBetween(kind, from, to)) toAccountId = '';
	});

	const save = new FormSave(
		untrack(() => inPlace)
			? 'This may not have been saved. Check your connection, then look for it in the list.'
			: 'This may not have been saved. Check your connection, then reload the page.',
		undefined,
		untrack(() => inPlace)
	);

	$effect(() => {
		isDirty =
			amount !== start.amount ||
			description !== start.description ||
			nextDate !== start.nextDate ||
			otherDay !== start.otherDay ||
			endDate !== start.endDate ||
			(categoryId ?? start.categoryId) !== start.categoryId ||
			(accountId ?? start.accountId) !== start.accountId ||
			(toAccountId ?? start.toAccountId) !== start.toAccountId ||
			(frequency ?? start.frequency) !== start.frequency;
	});
</script>

<form
	method="POST"
	{action}
	class="flex flex-col gap-4"
	{@attach fromAction(enhance, () => save.submit)}
>
	{#if save.problem}
		<p role="alert" class={alertClass}>{save.problem}</p>
	{/if}
	{#if expectedId !== undefined}<input type="hidden" name="id" value={expectedId} />{/if}

	<div class="grid grid-cols-[3fr_2fr] gap-3">
		<Field label="Description" error={errors?.description}>
			{#snippet control(attributes)}
				<input
					{...attributes}
					name="description"
					bind:value={description}
					required
					maxlength="200"
					autocomplete="off"
					class={inputClass}
				/>
			{/snippet}
		</Field>
		<Field label="Amount" error={errors?.amountCents}>
			{#snippet control(attributes)}
				<input
					{...attributes}
					name="amount"
					bind:value={amount}
					required
					inputmode="decimal"
					autocomplete="off"
					placeholder="0.00"
					class={inputClass}
				/>
			{/snippet}
		</Field>
	</div>

	<Field label="Category" error={errors?.categoryId}>
		{#snippet control(attributes)}
			<select
				{...attributes}
				name="categoryId"
				bind:value={categoryId}
				defaultValue={start.categoryId}
				required
				class={inputClass}
			>
				<option value="">Choose…</option>
				<CategoryOptions {categories} />
			</select>
		{/snippet}
	</Field>

	<div class={['grid gap-4', isMove && 'sm:grid-cols-2']}>
		<Field label={isMove ? 'From account' : 'Account'} error={errors?.accountId}>
			{#snippet control(attributes)}
				<select
					{...attributes}
					name="accountId"
					bind:value={accountId}
					defaultValue={start.accountId}
					required
					class={inputClass}
				>
					<option value="">Choose…</option>
					<AccountOptions accounts={accountChoices} />
				</select>
			{/snippet}
		</Field>
		{#if isMove}
			<Field label="To account" error={errors?.toAccountId}>
				{#snippet control(attributes)}
					<select
						{...attributes}
						name="toAccountId"
						bind:value={toAccountId}
						defaultValue={start.toAccountId}
						required
						class={inputClass}
					>
						<option value="">Choose…</option>
						<AccountOptions
							accounts={accountChoices}
							isDisabled={(account: Account) =>
								from !== undefined && !canMoveBetween(kind, from, account)}
						/>
					</select>
				{/snippet}
			</Field>
		{/if}
	</div>

	<div class="grid gap-x-3 gap-y-4 min-[360px]:grid-cols-2">
		<Field label="Repeats" error={errors?.frequency}>
			{#snippet control(attributes)}
				<select
					{...attributes}
					name="frequency"
					bind:value={frequency}
					defaultValue={start.frequency}
					required
					class={inputClass}
				>
					{#each Object.entries(FREQUENCIES) as [value, label] (value)}
						<option {value}>{label}</option>
					{/each}
				</select>
			{/snippet}
		</Field>
		<Field label="Next date" error={errors?.nextDate}>
			{#snippet control(attributes)}
				<input
					{...attributes}
					name="nextDate"
					type="date"
					bind:value={nextDate}
					required
					class="{inputClass} appearance-none"
				/>
			{/snippet}
		</Field>
		{#if isTwice}
			<Field label="Also on day" error={errors?.otherDay}>
				{#snippet control(attributes)}
					<input
						{...attributes}
						name="otherDay"
						bind:value={otherDay}
						required
						inputmode="numeric"
						autocomplete="off"
						placeholder="1 to 31"
						class={inputClass}
					/>
				{/snippet}
			</Field>
		{/if}
		<Field label="Last date (optional)" error={errors?.endDate}>
			{#snippet control(attributes)}
				<input
					{...attributes}
					name="endDate"
					type="date"
					bind:value={endDate}
					class="{inputClass} appearance-none"
				/>
			{/snippet}
		</Field>
	</div>
	{#if !(frequency ?? start.frequency).endsWith('weekly')}
		<p class="-mt-2 text-sm text-stone-600 dark:text-stone-400">
			In a month too short for that day, it falls on the last day.
		</p>
	{/if}

	<div
		class={[
			'flex gap-3',
			// In view however short the window is
			inPlace &&
				'sticky bottom-0 z-6 -mx-4 border-t border-stone-200 bg-white px-4 py-3 dark:border-stone-800 dark:bg-stone-900'
		]}
	>
		<button disabled={save.submitting} class="{primaryButtonClass} flex-1">
			{save.submitting ? 'Saving…' : 'Save'}
		</button>
		{#if inPlace}
			<button type="button" onclick={oncancel} class="{secondaryButtonClass} flex-1">Cancel</button>
		{:else}
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the page resolves it -->
			<a href={cancelHref} data-sveltekit-reset="false" class={secondaryButtonClass}>Cancel</a>
		{/if}
	</div>
</form>
