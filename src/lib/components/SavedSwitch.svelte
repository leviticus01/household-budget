<script lang="ts">
	import { enhance, type SubmitFunction } from '$app/forms';
	import { refreshAll } from '$app/navigation';
	import { onMount, untrack } from 'svelte';
	import { fromAction } from 'svelte/attachments';
	import { alertClass, secondaryButtonClass } from './styles.ts';
	import Switch from './Switch.svelte';

	// A switch that saves itself as soon as it is changed

	interface Props {
		action: string;
		name: string;
		label: string;
		help?: string;
		/** The button that saves it without JavaScript. */
		buttonText: string;
		checked: boolean;
	}

	let { action, name, label, help, buttonText, checked = $bindable() }: Props = $props();

	let form: HTMLFormElement;
	let submitting = false;
	let changedAgain = false;
	let problem = $state('');

	// It may have been tapped before scripts loaded, when nothing was listening to save it
	const saved = untrack(() => checked);
	onMount(() => {
		if (checked !== saved) form.requestSubmit();
	});

	type Fields = Record<string, unknown> | undefined;

	const submit: SubmitFunction<Fields, Fields> = ({ cancel }) => {
		// Only the latest choice matters
		if (submitting) {
			changedAgain = true;
			return cancel();
		}
		submitting = true;
		return async ({ result, update }) => {
			submitting = false;
			if (result.type === 'redirect') return update();
			problem =
				result.type === 'success'
					? ''
					: 'This choice may not have been saved. Check your connection, then try again.';
			if (changedAgain) {
				changedAgain = false;
				form?.requestSubmit();
			} else if (result.type === 'success') {
				// Other pages use the choice too, and may have been loaded early
				await refreshAll();
			}
		};
	};
</script>

<form
	bind:this={form}
	method="POST"
	{action}
	onchange={() => form.requestSubmit()}
	class="flex flex-col gap-3"
	{@attach fromAction(enhance, () => submit)}
>
	<Switch {name} {label} {help} bind:checked />
	<noscript><button class={secondaryButtonClass}>{buttonText}</button></noscript>
</form>
{#if problem}
	<p role="alert" class="{alertClass} mt-3">{problem}</p>
{/if}
