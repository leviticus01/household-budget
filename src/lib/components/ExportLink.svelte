<script lang="ts">
	import { resolve } from '$app/paths';
	import { FileShare } from './file-share.svelte.ts';
	import { alertClass } from './styles.ts';

	interface Props {
		/** The search whose transactions to export, as in the address. */
		search: string;
		/** How the link looks. */
		class: string;
	}

	let { search, class: className }: Props = $props();

	const share = new FileShare();
	const address = $derived(resolve(`/export/transactions?${search}`));
</script>

<div class="flex flex-col items-end gap-2">
	{#if share.isWaiting(address) && !share.fetching}
		<button type="button" class={className} onclick={() => share.shareWaiting()}>Save CSV</button>
	{:else}
		<!-- Not `download`, which would save the sign-in page as the file once a session has ended -->
		<a
			href={resolve(`/export/transactions?${search}`)}
			data-sveltekit-reload
			class={className}
			onclick={(event) =>
				share.take(event, address, { name: 'transactions.csv', type: 'text/csv' })}
		>
			Export CSV
		</a>
	{/if}
	{#if share.problem}<p role="alert" class={alertClass}>{share.problem}</p>{/if}
</div>
