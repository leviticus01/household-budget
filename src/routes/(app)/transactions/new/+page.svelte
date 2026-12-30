<script lang="ts">
	import { cardClass } from '#lib/components/styles.ts';
	import Notice from '#lib/components/Notice.svelte';
	import TransactionForm from '#lib/components/TransactionForm.svelte';
	import { pageTitle } from '#lib/page-title.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head>
	<title>{pageTitle('Add transaction')}</title>
</svelte:head>

<h1 class="text-2xl font-semibold tracking-tight sm:text-3xl">Add transaction</h1>

<Notice result={form} />

<section class="{cardClass} p-4 sm:p-6">
	<TransactionForm
		initial={form?.values ?? data.initial}
		errors={form?.errors}
		accounts={data.accounts}
		categories={data.categories}
		suggestions={data.suggestions}
	/>
</section>
