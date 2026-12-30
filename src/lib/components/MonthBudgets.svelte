<script lang="ts">
	import { enhance } from '$app/forms';
	import { fromAction } from 'svelte/attachments';
	import { formatPlan } from '#lib/domain/budgets.ts';
	import type { Plan } from '#lib/domain/types.ts';
	import { FormSave } from './form-save.svelte.ts';
	import { alertClass, secondaryButtonClass } from './styles.ts';

	interface Props {
		action: string;
		categoryId: number;
		/** The months that have a budget of their own. */
		months: (Plan & { month: number })[];
		/** January to December. */
		monthNames: string[];
		onRemoved: () => void;
	}

	let { action, categoryId, months, monthNames, onRemoved }: Props = $props();

	const save = new FormSave(
		'This may not have been removed. Check your connection, then reload the page.',
		() => onRemoved()
	);
</script>

<form method="POST" {action} {@attach fromAction(enhance, () => save.submit)}>
	{#if save.problem}
		<p role="alert" class="{alertClass} mb-3">{save.problem}</p>
	{/if}
	<input type="hidden" name="id" value={categoryId} />
	<ul class="flex flex-col gap-2">
		{#each months as own (own.month)}
			{const name = $derived(monthNames[own.month - 1])}
			<li class="flex items-center gap-3">
				<span class="min-w-0 flex-1">
					{name}: <span class="font-medium tabular-nums">{formatPlan(own)}</span>
				</span>
				<button
					name="month"
					value={own.month}
					disabled={save.submitting}
					aria-label="Remove {name}'s own budget"
					class={secondaryButtonClass}
				>
					Remove
				</button>
			</li>
		{/each}
	</ul>
</form>
