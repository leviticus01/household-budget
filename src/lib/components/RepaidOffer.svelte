<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { fromAction } from 'svelte/attachments';
	import { formatCents } from '#lib/domain/money.ts';
	import { submitInPlace, type InPlace } from './form-save.svelte.ts';
	import { cardClass, primaryButtonClass, secondaryButtonClass } from './styles.ts';

	interface Props {
		/** What the repayment just added may have paid back, oldest first. Never empty. */
		expenses: { id: number; description: string; amountCents: number; day: string }[];
		/** The list being shown, to return to without the question. Not used in the side panel. */
		search?: string;
		/** In the side panel: what to do with the answer, and how to close the question. */
		panel?: InPlace & { decline: () => void };
	}

	let { expenses, search = '', panel }: Props = $props();

	const only = $derived(expenses.length === 1 ? expenses[0] : null);
</script>

{#snippet tick(id: number, text: string, label?: string)}
	<form
		method="POST"
		action={panel ? '/transactions?/flag' : `?${search}&/flag`}
		class={['flex', only && 'flex-1']}
		{@attach fromAction(enhance, () => panel && submitInPlace(panel))}
	>
		<input type="hidden" name="id" value={id} />
		<input type="hidden" name="flag" value="reimbursed" />
		<input type="hidden" name="isOn" value="on" />
		<button aria-label={label} class="{primaryButtonClass} flex-1 whitespace-nowrap">{text}</button>
	</form>
{/snippet}

{#snippet decline(text: string)}
	{#if panel}
		<button type="button" onclick={panel.decline} class={secondaryButtonClass}>{text}</button>
	{:else}
		<a
			href={resolve(`/(app)/transactions?${search}`)}
			data-sveltekit-reset="false"
			data-sveltekit-replacestate
			class={secondaryButtonClass}
		>
			{text}
		</a>
	{/if}
{/snippet}

<section aria-labelledby="repaid" class="{cardClass} p-4">
	<h2 id="repaid" class="font-medium wrap-anywhere">
		{only ? `Did this pay back “${only.description}”?` : 'Which expense did this pay back?'}
	</h2>
	{#if only}
		<p class="text-sm text-stone-600 dark:text-stone-400">
			{formatCents(only.amountCents)} on {only.day}
		</p>
		<div class="mt-3 flex gap-3">
			{@render tick(only.id, 'Yes, tick as reimbursed')}
			{@render decline('No')}
		</div>
	{:else}
		<p class="text-sm text-stone-600 dark:text-stone-400">
			Each is {formatCents(expenses[0].amountCents)} and not ticked as reimbursed.
		</p>
		<ul class="my-3 flex flex-col gap-3">
			{#each expenses as { id, description, day } (id)}
				<li class="flex items-center gap-3">
					<span class="min-w-0 flex-1">
						<span class="block font-medium wrap-anywhere">{description}</span>
						<span class="block text-sm text-stone-600 dark:text-stone-400">{day}</span>
					</span>
					{@render tick(id, 'This one', `This one: ${description}, ${day}`)}
				</li>
			{/each}
		</ul>
		<div class="flex">{@render decline('None of these')}</div>
	{/if}
</section>
