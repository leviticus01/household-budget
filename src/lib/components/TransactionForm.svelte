<script lang="ts">
	import { enhance } from '$app/forms';
	import { onMount, untrack, type Snippet } from 'svelte';
	import { fromAction } from 'svelte/attachments';
	import {
		canMoveBetween,
		canUseAccount,
		isReimbursable,
		movesMoney
	} from '#lib/domain/transactions.ts';
	import type { Account, Category } from '#lib/domain/types.ts';
	import type { TransactionFormValues } from '#lib/transaction-form.ts';
	import AccountOptions from './AccountOptions.svelte';
	import CategoryOptions from './CategoryOptions.svelte';
	import DescriptionInput from './DescriptionInput.svelte';
	import Field from './Field.svelte';
	import { FormSave, type InPlace } from './form-save.svelte.ts';
	import { alertClass, inputClass, primaryButtonClass, secondaryButtonClass } from './styles.ts';
	import Switch from './Switch.svelte';

	interface Props {
		/** Where to post, or undefined for the current page's default action. */
		action?: string;
		/** The transaction being edited, or undefined when adding one. */
		transactionId?: number;
		initial: TransactionFormValues;
		errors?: {
			amountCents?: string;
			date?: string;
			description?: string;
			categoryId?: string;
			accountId?: string;
			toAccountId?: string;
			notes?: string;
			reimbursed?: string;
		};
		accounts: (Account & { name: string; active: boolean })[];
		categories: Category[];
		suggestions: { description: string; categoryId: number }[];
		/** Extra buttons under Save. */
		buttons?: Snippet;
		/** In the desktop's side panel, which has room for every field: what to do with the result. */
		inPlace?: InPlace;
		/** Whether anything differs from how the form started. */
		isDirty?: boolean;
	}

	let {
		action,
		transactionId,
		initial,
		errors,
		accounts,
		categories,
		suggestions,
		buttons,
		inPlace,
		isDirty = $bindable(false)
	}: Props = $props();

	// The form keeps its own copy of the values, so a failed save or a refresh never undoes typing.
	const start = untrack(() => initial);
	let amount = $state(start.amount);
	let date = $state(start.date);
	let description = $state(start.description);
	let notes = $state(start.notes);
	let moneyBack = $state(start.moneyBack);
	let reimbursed = $state(start.reimbursed);
	let pending = $state(start.pending);
	// Svelte keeps text typed before it starts, but would put a <select> back to its bound value.
	// Starting undefined makes it take whatever is selected, which is `defaultValue` or a new choice.
	let categoryId = $state<string>();
	let accountId = $state<string>();
	let toAccountId = $state<string>();

	const category = $derived(
		categories.find((c) => String(c.id) === (categoryId ?? start.categoryId))
	);
	// Until a category is chosen, offer the accounts that an ordinary expense can use
	const kind = $derived(category?.kind ?? 'expense');
	const isMove = $derived(movesMoney(kind));
	const from = $derived(accounts.find((a) => String(a.id) === (accountId ?? start.accountId)));
	const to = $derived(accounts.find((a) => String(a.id) === (toAccountId ?? start.toAccountId)));

	// Archived ones are offered only where the saved transaction already uses them
	const categoryChoices = $derived(
		categories.filter((c) => c.active || String(c.id) === start.categoryId)
	);
	const accountChoices = $derived(
		accounts.filter(
			(a) =>
				canUseAccount(kind, a.type) &&
				(a.active || [start.accountId, start.toAccountId].includes(String(a.id)))
		)
	);

	const canTickReimbursed = $derived(category && isReimbursable(category) && !moneyBack);

	// What is under More. Editing something that uses it starts with it open, and the button says how
	// much is set, so that nothing is hidden by surprise.
	let more = $state<HTMLDetailsElement>();
	// `open` is left out rather than false, which would close it on anyone who opened it before the
	// page's scripts started.
	const startsOpen = start.moneyBack || start.reimbursed || start.pending || start.notes !== '';
	const setCount = $derived(
		[!isMove && moneyBack, canTickReimbursed && reimbursed, pending, notes.trim() !== ''].filter(
			Boolean
		).length
	);
	$effect(() => {
		if (more && (errors?.notes || errors?.reimbursed)) more.open = true;
	});

	// Changing the category or an account can rule out what was chosen before
	$effect(() => {
		if (from && !canUseAccount(kind, from.type)) accountId = '';
		if (isMove && from && to && !canMoveBetween(kind, from, to)) toAccountId = '';
	});

	// A new transaction starts with the account used last. If that is a card, a card payment is most
	// likely paying it off, so it belongs on the other side. An account chosen by hand stays put.
	const lastCard = untrack(() => {
		const isNew = transactionId === undefined && start.categoryId === '';
		const last = accounts.find((a) => String(a.id) === start.accountId);
		return isNew && last?.type === 'credit' ? start.accountId : null;
	});
	$effect(() => {
		const isCardPayment = kind === 'card_payment';
		untrack(() => {
			if (!lastCard) return;
			if (isCardPayment && (accountId ?? start.accountId) === lastCard && !toAccountId) {
				toAccountId = lastCard;
				accountId = '';
			} else if (!isCardPayment && toAccountId === lastCard && !accountId) {
				accountId = lastCard;
				toAccountId = '';
			}
		});
	});

	// Suggest a category only while nobody has chosen one
	let categoryChosen = start.categoryId !== '';

	function suggestCategory() {
		if (categoryChosen) return;
		const typed = description.trim().toLowerCase();
		const match = suggestions.find((s) => s.description.toLowerCase() === typed);
		const isActive = categories.some((c) => c.id === match?.categoryId && c.active);
		categoryId = match && isActive ? String(match.categoryId) : '';
	}

	onMount(() => {
		if (categoryId) categoryChosen = true;
		else if (description) suggestCategory();
	});

	const save = new FormSave(
		'This may not have been saved. Check your connection and Transactions first.',
		undefined,
		untrack(() => inPlace)
	);

	$effect(() => {
		// What the form filled in by itself isn't a change, such as the account of a card payment,
		// but it only does that after something was chosen
		isDirty =
			amount !== start.amount ||
			date !== start.date ||
			description !== start.description ||
			notes !== start.notes ||
			moneyBack !== start.moneyBack ||
			reimbursed !== start.reimbursed ||
			pending !== start.pending ||
			(categoryId ?? start.categoryId) !== start.categoryId ||
			(accountId ?? start.accountId) !== start.accountId ||
			(toAccountId ?? start.toAccountId) !== start.toAccountId;
	});
</script>

{#snippet extras()}
	{#if !isMove}
		<Switch
			name="moneyBack"
			label="Money back"
			help={category?.kind === 'income'
				? 'Income you had to return. It leaves the account.'
				: 'A refund or repayment. It goes into the account.'}
			bind:checked={moneyBack}
		/>
	{/if}

	{#if canTickReimbursed}
		<div>
			<label class="flex min-h-11 items-center gap-3 font-medium">
				<input
					name="reimbursed"
					type="checkbox"
					bind:checked={reimbursed}
					class="size-5 accent-emerald-700"
				/>
				Reimbursed
			</label>
			{#if errors?.reimbursed}
				<p class="text-sm text-red-800 dark:text-red-300">{errors.reimbursed}</p>
			{/if}
		</div>
	{/if}

	<label class="flex min-h-11 items-center gap-3 font-medium">
		<input
			name="pending"
			type="checkbox"
			bind:checked={pending}
			class="size-5 accent-emerald-700"
		/>
		Pending
	</label>

	<Field label="Notes (optional)" error={errors?.notes}>
		{#snippet control(attributes)}
			<textarea
				{...attributes}
				name="notes"
				bind:value={notes}
				rows="2"
				maxlength="2000"
				class="{inputClass} py-2"></textarea>
		{/snippet}
	</Field>
{/snippet}

<form
	method="POST"
	{action}
	class="flex flex-col gap-4"
	{@attach fromAction(enhance, () => save.submit)}
>
	{#if save.problem}
		<p role="alert" class={alertClass}>{save.problem}</p>
	{/if}
	{#if transactionId !== undefined}
		<input type="hidden" name="id" value={transactionId} />
	{/if}

	<div class="grid grid-cols-[2fr_3fr] gap-3">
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
		<Field label="Date" error={errors?.date}>
			{#snippet control(attributes)}
				<input
					{...attributes}
					name="date"
					type="date"
					bind:value={date}
					required
					class="{inputClass} appearance-none"
				/>
			{/snippet}
		</Field>
	</div>

	<Field label="Description" error={errors?.description}>
		{#snippet control(attributes)}
			<DescriptionInput
				{attributes}
				bind:value={description}
				descriptions={suggestions.map((s) => s.description)}
				onchanged={suggestCategory}
			/>
		{/snippet}
	</Field>

	<Field label="Category" error={errors?.categoryId}>
		{#snippet control(attributes)}
			<select
				{...attributes}
				name="categoryId"
				bind:value={categoryId}
				defaultValue={start.categoryId}
				onchange={() => (categoryChosen = true)}
				required
				class={inputClass}
			>
				<option value="">Choose…</option>
				<CategoryOptions categories={categoryChoices} />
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
	{#if kind === 'saving'}
		<p class="-mt-2 text-sm text-stone-600 dark:text-stone-400">
			Money sent to an external account counts as spending. Money coming back is subtracted.
		</p>
	{/if}

	{#if inPlace}
		<input type="hidden" name="inPanel" value="1" />
		{@render extras()}
		<!-- In view however short the window is -->
		<div
			class="sticky bottom-0 z-6 -mx-4 flex gap-3 border-t border-stone-200 bg-white px-4 py-3 dark:border-stone-800 dark:bg-stone-900"
		>
			<button disabled={save.submitting} class="{primaryButtonClass} flex-1">
				{save.submitting ? 'Saving…' : 'Save'}
			</button>
			{@render buttons?.()}
		</div>
	{:else}
		<!-- Save sits beside More, in place of being pushed down the page by what More holds -->
		<div class="relative">
			<details bind:this={more} {...startsOpen ? { open: true } : {}}>
				<summary
					class="{secondaryButtonClass} w-[calc(50%-0.375rem)] cursor-pointer list-none gap-2 [&::-webkit-details-marker]:hidden"
				>
					More{setCount > 0 ? ` (${setCount} set)` : ''}
					<svg
						viewBox="0 0 24 24"
						class="size-4 in-open:rotate-180"
						fill="none"
						stroke="currentColor"
						stroke-width="2"
						stroke-linecap="round"
						stroke-linejoin="round"
						aria-hidden="true"
					>
						<path d="M6 9l6 6l6-6" />
					</svg>
				</summary>
				<div class="flex flex-col gap-4 pt-4">
					{@render extras()}
				</div>
			</details>
			<button
				disabled={save.submitting}
				class="{primaryButtonClass} absolute top-0 right-0 w-[calc(50%-0.375rem)]"
			>
				{save.submitting ? 'Saving…' : 'Save'}
			</button>
		</div>
	{/if}

	{#if buttons && !inPlace}
		<div class="flex flex-wrap gap-3">{@render buttons()}</div>
	{/if}
</form>
