<script lang="ts">
	import { resolve } from '$app/paths';
	import AccountsList from '#lib/components/AccountsList.svelte';
	import CategoriesList from '#lib/components/CategoriesList.svelte';
	import MenuHeading from '#lib/components/MenuHeading.svelte';
	import Notice from '#lib/components/Notice.svelte';
	import { compactButtonClass } from '#lib/components/styles.ts';
	import { pageTitle } from '#lib/page-title.ts';
	import type { AccountFormValues, CategoryFormValues } from '#lib/settings-forms.ts';
	import type { ListPlace, ListResult } from '#lib/settings-lists.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const PAGE = resolve('/(app)/menu/accounts-categories');

	/** What an action returned, if it was about this list. */
	const resultOf = <Values,>(list: string) =>
		form && 'list' in form && form.list === list ? (form as ListResult<Values>) : null;
	const accountResult = $derived(resultOf<AccountFormValues>('account'));
	const categoryResult = $derived(resultOf<CategoryFormValues>('category'));

	const placeOf = (list: 'account' | 'category'): ListPlace => ({
		href: PAGE,
		addHref: `${PAGE}?add=${list}`,
		editHref: (id) => `${PAGE}?${list}=${id}`,
		action: `?/${list}-`
	});
</script>

<svelte:head>
	<title>{pageTitle('Accounts & Categories')}</title>
</svelte:head>

{#snippet heading(id: string, title: string, add: string, href: string)}
	<div class="flex flex-wrap items-center justify-between gap-2">
		<h2 {id} class="text-xl font-semibold">{title}</h2>
		<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved above -->
		<a {href} data-sveltekit-reset="false" class={compactButtonClass}>{add}</a>
	</div>
{/snippet}

<MenuHeading title="Accounts & Categories" />

<div class="@container">
	<div class="grid max-w-6xl items-start gap-6 @min-[44rem]:grid-cols-2">
		<section aria-labelledby="accounts" class="flex min-w-0 flex-col gap-4">
			{@render heading('accounts', 'Accounts', 'Add an account', placeOf('account').addHref)}
			<Notice result={accountResult} />
			<AccountsList
				accounts={data.accounts}
				isAdding={data.adding === 'account'}
				editingId={data.accountId}
				result={accountResult}
				place={placeOf('account')}
				isCompact
			/>
		</section>
		<section aria-labelledby="categories" class="flex min-w-0 flex-col gap-4">
			{@render heading('categories', 'Categories', 'Add a category', placeOf('category').addHref)}
			<Notice result={categoryResult} />
			<CategoriesList
				categories={data.categories}
				isAdding={data.adding === 'category'}
				editingId={data.categoryId}
				result={categoryResult}
				place={placeOf('category')}
				isCompact
			/>
		</section>
	</div>
</div>
