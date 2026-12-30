<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Props {
		label: string;
		error?: string;
		/** Receives the attributes that tie the control to its label and error. */
		control: Snippet<
			[{ id: string; 'aria-invalid'?: 'true'; 'aria-describedby': string | undefined }]
		>;
	}

	let { label, error, control }: Props = $props();
	const id = $props.id();
</script>

<div class="flex min-w-0 flex-col gap-1">
	<label for={id} class="text-sm font-medium">{label}</label>
	{@render control({
		id,
		'aria-invalid': error ? 'true' : undefined,
		'aria-describedby': error ? `${id}-error` : undefined
	})}
	{#if error}
		<p id="{id}-error" class="text-sm text-red-800 dark:text-red-300">{error}</p>
	{/if}
</div>
