<script lang="ts">
	import { alertClass } from './styles.ts';

	interface Props {
		/** What an action returned: what it did, or why it couldn't. */
		result: { message?: string; problem?: string } | null | undefined;
	}

	let { result }: Props = $props();
</script>

{#if result?.problem}
	<p role="alert" class="{alertClass} wrap-anywhere">{result.problem}</p>
{:else if result?.message}
	<p
		role="status"
		class="rounded-lg bg-emerald-50 px-3 py-2 wrap-anywhere text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200"
	>
		{result.message}
	</p>
{/if}
