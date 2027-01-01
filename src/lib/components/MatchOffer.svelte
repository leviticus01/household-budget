<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { fromAction } from 'svelte/attachments';
	import { formatCents } from '#lib/domain/money.ts';
	import { submitInPlace, type InPlace } from './form-save.svelte.ts';
	import { cardClass, primaryButtonClass, secondaryButtonClass } from './styles.ts';

	interface Props {
		/** The expected transaction that the one just added looks like. */
		match: {
			expectedId: number;
			transactionId: number;
			description: string;
			amountCents: number;
			date: string;
			day: string;
		};
		/** The list being shown, to return to without the question. Not used in the side panel. */
		search?: string;
		/** In the side panel: what to do with the answer, and how to close the question. */
		panel?: InPlace & { decline: () => void };
	}

	let { match, search = '', panel }: Props = $props();
</script>

<section aria-labelledby="match" class="{cardClass} p-4">
	<h2 id="match" class="font-medium wrap-anywhere">
		Is this your expected “{match.description}”?
	</h2>
	<p class="text-sm text-stone-600 dark:text-stone-400">
		{formatCents(match.amountCents)}, due {match.day}
	</p>
	<div class="mt-3 flex gap-3">
		<form
			method="POST"
			action={panel ? '/transactions?/match' : `?${search}&/match`}
			class="flex flex-1"
			{@attach fromAction(enhance, () => panel && submitInPlace(panel))}
		>
			<input type="hidden" name="transactionId" value={match.transactionId} />
			<input type="hidden" name="id" value={match.expectedId} />
			<input type="hidden" name="date" value={match.date} />
			<button class="{primaryButtonClass} flex-1">Yes, mark it as entered</button>
		</form>
		{#if panel}
			<button type="button" onclick={panel.decline} class={secondaryButtonClass}>No</button>
		{:else}
			<a
				href={resolve(`/(app)/transactions?${search}`)}
				data-sveltekit-reset="false"
				data-sveltekit-replacestate
				class={secondaryButtonClass}
			>
				No
			</a>
		{/if}
	</div>
</section>
