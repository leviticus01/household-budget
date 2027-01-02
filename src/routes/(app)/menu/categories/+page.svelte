<script lang="ts">
	import { resolve } from '$app/paths';
	import CategoriesList from '#lib/components/CategoriesList.svelte';
	import MenuHeading from '#lib/components/MenuHeading.svelte';
	import Notice from '#lib/components/Notice.svelte';
	import { pageTitle } from '#lib/page-title.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const PAGE = resolve('/(app)/menu/categories');
</script>

<svelte:head>
	<title>{pageTitle('Categories')}</title>
</svelte:head>

<MenuHeading title="Categories" />
<Notice result={form} />

<CategoriesList
	categories={data.categories}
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
