<script lang="ts">
	import { resolve } from '$app/paths';
	import CategoryForm from '#lib/components/CategoryForm.svelte';
	import ConfirmAction from '#lib/components/ConfirmAction.svelte';
	import Notice from '#lib/components/Notice.svelte';
	import SettingsGroup from '#lib/components/SettingsGroup.svelte';
	import SettingsHeading from '#lib/components/SettingsHeading.svelte';
	import SettingsRow from '#lib/components/SettingsRow.svelte';
	import { cardClass, primaryButtonClass } from '#lib/components/styles.ts';
	import { CATEGORY_KINDS } from '#lib/domain/categories.ts';
	import { sectionOf, type CategoryList } from '#lib/domain/month.ts';
	import { pageTitle } from '#lib/page-title.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const PAGE = resolve('/(app)/settings/categories');

	// A failed save comes back without `add` or `edit` in the address when JavaScript is off
	const isAdding = $derived(data.isAdding || form?.failed?.id === null);
	const editingId = $derived(form?.failed?.id ?? data.editingId);

	const active = $derived(data.categories.filter((c) => c.active));
	const inList = (list: CategoryList) => active.filter((c) => sectionOf(c) === list);
	const groups = $derived(
		[
			{ title: 'Expenses', categories: inList('expenses') },
			{ title: 'Income', categories: inList('income') },
			{ title: 'Other', categories: [...inList('saving'), ...inList('uncounted')] },
			{ title: 'Archived', categories: data.categories.filter((c) => !c.active) }
		].filter((group) => group.categories.length > 0)
	);

	const failedValues = (id: number | null) =>
		form?.failed && form.failed.id === id ? form.failed.values : null;
</script>

<svelte:head>
	<title>{pageTitle('Categories')}</title>
</svelte:head>

<SettingsHeading title="Categories" />
<Notice result={form} />

{#if isAdding}
	<section aria-labelledby="add" class="{cardClass} p-4">
		<h2 id="add" class="mb-4 text-lg font-medium">Add a category</h2>
		<CategoryForm
			action="?/create"
			cancelHref={PAGE}
			initial={failedValues(null) ?? { name: '', kind: '', countsTowardTotals: true }}
			errors={failedValues(null) ? form?.errors : undefined}
		/>
	</section>
{:else}
	<a href={resolve('/(app)/settings/categories?add=1')} class={primaryButtonClass}>
		Add a category
	</a>
{/if}

{#each groups as { title, categories } (title)}
	<SettingsGroup {title}>
		{#each categories as category (category.id)}
			{const isOpen = $derived(category.id === editingId)}
			<SettingsRow
				id="category-{category.id}"
				name={category.name}
				details={title === 'Other' || title === 'Archived'
					? [
							`${CATEGORY_KINDS[category.kind]}${category.countsTowardTotals ? '' : ' · not counted'}`
						]
					: []}
				href={isOpen ? PAGE : `${PAGE}?edit=${category.id}`}
				{isOpen}
			>
				<CategoryForm
					action="?/update"
					cancelHref={PAGE}
					{category}
					initial={failedValues(category.id) ?? category}
					errors={failedValues(category.id) ? form?.errors : undefined}
				/>
				<div class="flex justify-end gap-3">
					{#if category.active}
						<ConfirmAction
							action="?/archive"
							id={category.id}
							verb="Archive"
							question="Archive {category.name}?"
							explanation="It will disappear from forms, and from months without transactions in it. Its history is kept, and you can restore it here."
						/>
					{:else}
						<ConfirmAction
							action="?/restore"
							id={category.id}
							verb="Restore"
							question="Restore {category.name}?"
							explanation="It will be offered in forms and shown in every month again."
						/>
					{/if}
					{#if !category.isUsed}
						<ConfirmAction
							action="?/delete"
							id={category.id}
							verb="Delete"
							question="Delete {category.name}?"
							explanation="Any budgets it has will be deleted too. This can't be undone."
							isDestructive
						/>
					{/if}
				</div>
			</SettingsRow>
		{/each}
	</SettingsGroup>
{/each}
