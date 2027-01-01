<script lang="ts">
	import { enhance, type SubmitFunction } from '$app/forms';
	import { onMount, untrack } from 'svelte';
	import { fromAction } from 'svelte/attachments';
	import { secondaryButtonClass } from './styles.ts';

	interface Props {
		action: string;
		/** The transaction. */
		id: number;
		flag: 'pending' | 'reimbursed';
		label: string;
		/** What it belongs to, for screen readers. */
		description: string;
		checked: boolean;
		/** Smaller, for the desktop table. */
		isCompact?: boolean;
	}

	let { action, id, flag, label, description, checked, isCompact = false }: Props = $props();

	let form: HTMLFormElement;
	let isOn = $state(untrack(() => checked));
	let submitting = false;
	let problem = $state('');

	// It may have been tapped before scripts loaded, when nothing was listening to save it
	onMount(() => {
		if (isOn !== checked) form.requestSubmit();
	});

	type Fields = Record<string, unknown> | undefined;

	const submit: SubmitFunction<Fields, Fields> = ({ cancel }) => {
		if (submitting) return cancel();
		submitting = true;
		problem = '';
		return async ({ result, update }) => {
			submitting = false;
			if (result.type === 'error') {
				// Showing the error page would lose your place in the list
				isOn = checked;
				problem = 'Not saved. Check your connection, then try again.';
				return;
			}
			if (result.type === 'failure') isOn = checked;
			// Stays where it is, so several can be ticked in a row
			await update({ reset: false, refreshAll: true, navigate: false });
		};
	};
</script>

<form
	bind:this={form}
	method="POST"
	{action}
	onchange={() => form.requestSubmit()}
	{@attach fromAction(enhance, () => submit)}
>
	<input type="hidden" name="id" value={id} />
	<input type="hidden" name="flag" value={flag} />
	<label class={['flex items-center font-medium', isCompact ? 'min-h-7 gap-2' : 'min-h-11 gap-3']}>
		<input
			name="isOn"
			type="checkbox"
			bind:checked={isOn}
			class={['accent-emerald-700', isCompact ? 'size-4' : 'size-5']}
		/>
		{label}<span class="sr-only">: {description}</span>
	</label>
	<noscript><button class={secondaryButtonClass}>Update</button></noscript>
	{#if problem}
		<p role="alert" class="text-sm text-red-800 dark:text-red-300">{problem}</p>
	{/if}
</form>
