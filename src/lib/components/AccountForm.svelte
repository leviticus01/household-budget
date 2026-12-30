<script lang="ts">
	import { enhance } from '$app/forms';
	import { untrack } from 'svelte';
	import { fromAction } from 'svelte/attachments';
	import { ACCOUNT_TYPES, typeChoices } from '#lib/domain/accounts.ts';
	import type { AccountType } from '#lib/domain/types.ts';
	import type { AccountFormValues } from '#lib/settings-forms.ts';
	import Field from './Field.svelte';
	import { FormSave } from './form-save.svelte.ts';
	import { alertClass, inputClass, primaryButtonClass, secondaryButtonClass } from './styles.ts';

	interface Props {
		action: string;
		cancelHref: string;
		/** The account being edited, or undefined when adding one. */
		account?: { id: number; type: AccountType; isUsed: boolean };
		initial: AccountFormValues;
		errors?: Partial<Record<keyof AccountFormValues, string>>;
	}

	let { action, cancelHref, account, initial, errors }: Props = $props();

	// The form keeps its own copy of the values, so a failed save or a refresh never undoes typing
	const start = untrack(() => initial);
	let name = $state(start.name);
	let provider = $state(start.provider);
	let ownerLabel = $state(start.ownerLabel);
	// Starts undefined to keep a choice made before Svelte starts; see TransactionForm
	let type = $state<string>();

	const choices = $derived(typeChoices(account?.type ?? 'checking', account?.isUsed ?? false));

	const save = new FormSave(
		'This may not have been saved. Check your connection, then reload the page.'
	);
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
	{#if account}<input type="hidden" name="id" value={account.id} />{/if}

	<Field label="Name" error={errors?.name}>
		{#snippet control(attributes)}
			<input
				{...attributes}
				name="name"
				bind:value={name}
				required
				maxlength="60"
				autocomplete="off"
				class={inputClass}
			/>
		{/snippet}
	</Field>

	<div class="flex flex-col gap-1">
		<Field label="Type" error={errors?.type}>
			{#snippet control(attributes)}
				<select
					{...attributes}
					name="type"
					bind:value={type}
					defaultValue={start.type}
					required
					class={inputClass}
				>
					{#if !account}<option value="">Choose a type</option>{/if}
					{#each choices as choice (choice)}
						<option value={choice}>{ACCOUNT_TYPES[choice]}</option>
					{/each}
				</select>
			{/snippet}
		</Field>
		<p class="text-sm text-stone-600 dark:text-stone-400">
			{#if account?.isUsed}
				{choices.length > 1
					? 'It is in use, so it can only switch between checking and savings.'
					: "It is in use, so its type can't change."}
			{:else}
				External accounts, such as an IRA, only show where money went or came from.
			{/if}
		</p>
	</div>

	<div class="grid gap-x-3 gap-y-4 min-[360px]:grid-cols-2">
		<Field label="Provider (optional)" error={errors?.provider}>
			{#snippet control(attributes)}
				<input
					{...attributes}
					name="provider"
					bind:value={provider}
					maxlength="60"
					autocomplete="off"
					class={inputClass}
				/>
			{/snippet}
		</Field>
		<Field label="Owner (optional)" error={errors?.ownerLabel}>
			{#snippet control(attributes)}
				<input
					{...attributes}
					name="ownerLabel"
					bind:value={ownerLabel}
					maxlength="60"
					autocomplete="off"
					class={inputClass}
				/>
			{/snippet}
		</Field>
	</div>

	<div class="flex gap-3">
		<button disabled={save.submitting} class="{primaryButtonClass} flex-1">
			{save.submitting ? 'Saving…' : 'Save'}
		</button>
		<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the page resolves it -->
		<a href={cancelHref} data-sveltekit-reset="false" class={secondaryButtonClass}>Cancel</a>
	</div>
</form>
