<script lang="ts">
	import { enhance } from '$app/forms';
	import { untrack } from 'svelte';
	import { fromAction } from 'svelte/attachments';
	import { canCount, CATEGORY_KINDS } from '#lib/domain/categories.ts';
	import type { CategoryKind } from '#lib/domain/types.ts';
	import type { CategoryFormValues } from '#lib/settings-forms.ts';
	import Field from './Field.svelte';
	import { FormSave } from './form-save.svelte.ts';
	import { alertClass, inputClass, primaryButtonClass, secondaryButtonClass } from './styles.ts';
	import Switch from './Switch.svelte';

	interface Props {
		action: string;
		cancelHref: string;
		/** The category being edited, or undefined when adding one. */
		category?: { id: number; kind: CategoryKind; countsTowardTotals: boolean; isUsed: boolean };
		initial: CategoryFormValues;
		errors?: Partial<Record<keyof CategoryFormValues, string>>;
	}

	let { action, cancelHref, category, initial, errors }: Props = $props();

	// The form keeps its own copy of the values, so a failed save or a refresh never undoes typing
	const start = untrack(() => initial);
	let name = $state(start.name);
	let counts = $state(start.countsTowardTotals);
	// Starts undefined to keep a choice made before Svelte starts; see TransactionForm
	let kind = $state<string>();

	const chosen = $derived((kind ?? start.kind) as CategoryKind | '');
	const neverCounts = $derived(chosen !== '' && !canCount(chosen));
	const losesBudgets = $derived(
		category?.countsTowardTotals &&
			(neverCounts || !counts || (chosen === 'income' && category.kind !== 'income'))
	);

	const save = new FormSave(
		'This may not have been saved. Check your connection, then reload the page.'
	);
	const problem = $derived(save.problem || (category?.isUsed && errors?.countsTowardTotals));
</script>

<form
	method="POST"
	{action}
	class="flex flex-col gap-4"
	{@attach fromAction(enhance, () => save.submit)}
>
	{#if problem}
		<p role="alert" class={alertClass}>{problem}</p>
	{/if}
	{#if category}<input type="hidden" name="id" value={category.id} />{/if}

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

	{#if category?.isUsed}
		<input type="hidden" name="kind" value={category.kind} />
		{#if category.countsTowardTotals}<input type="hidden" name="counts" value="on" />{/if}
		<p class="text-sm text-stone-600 dark:text-stone-400">
			Type: {CATEGORY_KINDS[category.kind]}, {category.countsTowardTotals
				? 'counted in totals'
				: 'not counted in totals'}. This can't change, because it is in use.
		</p>
	{:else}
		<Field label="Type" error={errors?.kind}>
			{#snippet control(attributes)}
				<select
					{...attributes}
					name="kind"
					bind:value={kind}
					defaultValue={start.kind}
					required
					class={inputClass}
				>
					{#if !category}<option value="">Choose a type</option>{/if}
					{#each Object.entries(CATEGORY_KINDS) as [value, label] (value)}
						<option {value}>{label}</option>
					{/each}
				</select>
			{/snippet}
		</Field>
		{#if neverCounts}
			<p class="text-sm text-stone-600 dark:text-stone-400">
				Transfers and card payments never count toward totals.
			</p>
		{:else}
			<Switch
				name="counts"
				label="Counts toward totals"
				help="Leave it off for spending that gets paid back. Once it is in use, this and the type can't change."
				bind:checked={counts}
			/>
		{/if}
		{#if losesBudgets}
			<p class="text-sm text-stone-600 dark:text-stone-400">
				{neverCounts || !counts
					? 'Any budgets it has will be removed.'
					: 'Any percent budgets it has will be removed.'}
			</p>
		{/if}
	{/if}

	<div class="flex gap-3">
		<button disabled={save.submitting} class="{primaryButtonClass} flex-1">
			{save.submitting ? 'Saving…' : 'Save'}
		</button>
		<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the page resolves it -->
		<a href={cancelHref} data-sveltekit-reset="false" class={secondaryButtonClass}>Cancel</a>
	</div>
</form>
