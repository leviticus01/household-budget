<script lang="ts">
	import { resolve } from '$app/paths';
	import AccountsList from '#lib/components/AccountsList.svelte';
	import MenuHeading from '#lib/components/MenuHeading.svelte';
	import Notice from '#lib/components/Notice.svelte';
	import { pageTitle } from '#lib/page-title.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const PAGE = resolve('/(app)/menu/accounts');
</script>

<svelte:head>
	<title>{pageTitle('Accounts')}</title>
</svelte:head>

<MenuHeading title="Accounts" />
<Notice result={form} />

<AccountsList
	accounts={data.accounts}
	isAdding={data.isAdding}
	editingId={data.editingId}
	result={form}
	place={{
		href: PAGE,
		addHref: `${PAGE}?add=1`,
		editHref: (id) => `${PAGE}?edit=${id}`,
		action: '?/'
	}}
/>
