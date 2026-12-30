<script lang="ts">
	import { enhance } from '$app/forms';
	import { untrack } from 'svelte';
	import { fromAction } from 'svelte/attachments';
	import type { PlanFormValues } from '#lib/settings-forms.ts';
	import Field from './Field.svelte';
	import { FormSave } from './form-save.svelte.ts';
	import { alertClass, inputClass, primaryButtonClass } from './styles.ts';

	interface Props {
		action: string;
		/** Names the form for screen readers. */
		label: string;
		categoryId: number;
		/** Income can't be a percent of itself, so it has no choice of rule. */
		canUsePercent: boolean;
		initial: PlanFormValues;
		errors?: { categoryId?: string; month?: string; rule?: string; size?: string };
		monthLabel: string;
		/** What each month from January on is called in the list. */
		monthNames: string[];
		buttonText: string;
		/** Runs after a save, once the page shows it. */
		onSaved: () => void;
	}

	let {
		action,
		label,
		categoryId,
		canUsePercent,
		initial,
		errors,
		monthLabel,
		monthNames,
		buttonText,
		onSaved
	}: Props = $props();

	// The form keeps its own copy of the values, so a failed save or a refresh never undoes typing
	const start = untrack(() => initial);
	let size = $state(start.size);
	// These start undefined to keep a choice made before Svelte starts; see TransactionForm
	let rule = $state<string>();
	let month = $state<string>();

	const isPercent = $derived((rule ?? start.rule) === 'percent_of_income');

	const save = new FormSave(
		'This may not have been saved. Check your connection, then reload the page.',
		() => onSaved()
	);
	const problem = $derived(
		save.problem || errors?.categoryId || (canUsePercent ? '' : errors?.rule)
	);
</script>

<form
	method="POST"
	{action}
	aria-label={label}
	class="flex flex-col gap-4"
	{@attach fromAction(enhance, () => save.submit)}
>
	{#if problem}
		<p role="alert" class={alertClass}>{problem}</p>
	{/if}
	<input type="hidden" name="id" value={categoryId} />

	{#if canUsePercent}
		<Field label="Budget as" error={errors?.rule}>
			{#snippet control(attributes)}
				<select
					{...attributes}
					name="rule"
					bind:value={rule}
					defaultValue={start.rule}
					class={inputClass}
				>
					<option value="fixed">A set amount</option>
					<option value="percent_of_income">A percent of income</option>
				</select>
			{/snippet}
		</Field>
	{:else}
		<input type="hidden" name="rule" value="fixed" />
	{/if}

	<div class="grid gap-x-3 gap-y-4 min-[360px]:grid-cols-[2fr_3fr]">
		<Field label={isPercent ? 'Percent' : 'Amount'} error={errors?.size}>
			{#snippet control(attributes)}
				<input
					{...attributes}
					name="size"
					bind:value={size}
					required
					inputmode="decimal"
					autocomplete="off"
					placeholder={isPercent ? '10' : '0.00'}
					class={inputClass}
				/>
			{/snippet}
		</Field>
		<Field label={monthLabel} error={errors?.month}>
			{#snippet control(attributes)}
				<select
					{...attributes}
					name="month"
					bind:value={month}
					defaultValue={start.month}
					class={inputClass}
				>
					{#each monthNames as name, i (name)}
						<option value={String(i + 1)}>{name}</option>
					{/each}
				</select>
			{/snippet}
		</Field>
	</div>

	<button disabled={save.submitting} class={primaryButtonClass}>
		{save.submitting ? 'Saving…' : buttonText}
	</button>
</form>
