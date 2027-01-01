<script lang="ts">
	import { enhance, type SubmitFunction } from '$app/forms';
	import { fromAction } from 'svelte/attachments';
	import type { InPlace } from './form-save.svelte.ts';
	import { alertClass, cardClass, secondaryButtonClass } from './styles.ts';

	interface Props {
		action: string;
		/** The row it acts on. */
		id: number;
		/** The word on both buttons, such as "Delete". */
		verb: string;
		/** Asked in the confirmation, such as "Delete this transaction?" */
		question: string;
		/** What will happen. */
		explanation: string;
		/** Colors the confirming button as a warning. */
		isDestructive?: boolean;
		/** In the side panel: what to do in place of showing the result on the page. */
		inPlace?: InPlace;
	}

	let { action, id, verb, question, explanation, isDestructive = false, inPlace }: Props = $props();

	const uid = $props.id();
	let dialog: HTMLDialogElement;
	let submitting = $state(false);
	let problem = $state('');

	type Fields = Record<string, unknown> | undefined;

	const submit: SubmitFunction<Fields, Fields> = ({ cancel }) => {
		if (submitting) return cancel();
		submitting = true;
		problem = '';
		return async ({ result, update }) => {
			submitting = false;
			if (result.type === 'error') {
				problem = 'This may not have worked. Check your connection and try again.';
				return;
			}
			dialog.close();
			if (inPlace && result.type === 'success') return inPlace.saved(result.data ?? {}, '');
			if (inPlace && result.type === 'failure') return inPlace.refused(result.data ?? {});
			await update({ refreshAll: true });
		};
	};
</script>

<button
	type="button"
	onclick={() => dialog.showModal()}
	class={[secondaryButtonClass, isDestructive && 'text-red-800 dark:text-red-300']}
>
	{verb}
</button>

<dialog
	bind:this={dialog}
	aria-labelledby="{uid}-title"
	class="{cardClass} m-auto w-[calc(100%-2rem)] max-w-sm p-4 text-inherit backdrop:bg-black/50"
>
	<h2 id="{uid}-title" class="text-lg font-medium wrap-anywhere">{question}</h2>
	<p class="mt-1 wrap-anywhere text-stone-600 dark:text-stone-400">{explanation}</p>
	{#if problem}
		<p role="alert" class="{alertClass} mt-3">{problem}</p>
	{/if}
	<div class="mt-4 flex gap-3">
		<button type="button" onclick={() => dialog.close()} class="{secondaryButtonClass} flex-1">
			Keep it
		</button>
		<form method="POST" {action} class="flex flex-1" {@attach fromAction(enhance, () => submit)}>
			<input type="hidden" name="id" value={id} />
			<button
				disabled={submitting}
				class={[
					'min-h-11 flex-1 rounded-lg px-4 font-medium text-white disabled:opacity-60',
					isDestructive ? 'bg-red-800 hover:bg-red-900' : 'bg-emerald-800 hover:bg-emerald-900'
				]}
			>
				{verb}
			</button>
		</form>
	</div>
</dialog>
