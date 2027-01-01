<script lang="ts">
	import { enhance } from '$app/forms';
	import { untrack } from 'svelte';
	import { fromAction } from 'svelte/attachments';
	import type { StartFormValues } from '#lib/start-form.ts';
	import Field from './Field.svelte';
	import { FormSave } from './form-save.svelte.ts';
	import { alertClass, inputClass, primaryButtonClass, secondaryButtonClass } from './styles.ts';
	import Switch from './Switch.svelte';

	interface Props {
		/** YYYY-MM */
		month: string;
		monthName: string;
		/** The page to stay on, resolved. */
		path: string;
		initial: StartFormValues;
		errors?: { month?: string; sizeCents?: string };
		/** Whether there is an entered balance to remove. */
		canRemove: boolean;
		/** Runs after a save or removal, once the page shows it. */
		onSaved: () => void;
	}

	let { month, monthName, path, initial, errors, canRemove, onSaved }: Props = $props();

	// The form keeps its own copy of the values, so a failed save or a refresh never undoes typing
	const start = untrack(() => initial);
	let amount = $state(start.amount);
	let isBelowZero = $state(start.isBelowZero);

	const save = new FormSave(
		'This may not have been saved. Check your connection, then reload the page.',
		() => onSaved()
	);
	const problem = $derived(save.problem || errors?.month);
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- the page resolves it -->
<form
	method="POST"
	action="?month={month}&/saveStart#running-total"
	class="flex flex-col gap-4"
	{@attach fromAction(enhance, () => save.submit)}
>
	<p class="text-sm text-stone-600 dark:text-stone-400">
		The money you had available at the start of {monthName}, before that month's transactions.
	</p>
	{#if problem}
		<p role="alert" class={alertClass}>{problem}</p>
	{/if}
	<input type="hidden" name="month" value={month} />

	<Field label={isBelowZero ? 'Amount below zero' : 'Starting balance'} error={errors?.sizeCents}>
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

	<Switch
		name="isBelowZero"
		label="Below zero"
		help="You owed more than you had."
		bind:checked={isBelowZero}
	/>

	<div class="flex flex-wrap gap-3">
		<button disabled={save.submitting} class="{primaryButtonClass} flex-1">
			{save.submitting ? 'Saving…' : 'Save'}
		</button>
		<a href="{path}?month={month}" data-sveltekit-reset="false" class={secondaryButtonClass}>
			Cancel
		</a>
		{#if canRemove}
			<button
				formaction="?month={month}&/removeStart#running-total"
				formnovalidate
				disabled={save.submitting}
				class="{secondaryButtonClass} text-red-800 dark:text-red-300"
			>
				Remove
			</button>
		{/if}
	</div>
</form>
