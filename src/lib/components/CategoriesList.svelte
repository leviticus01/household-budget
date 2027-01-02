<script lang="ts">
	import type { PageData } from '../../routes/(app)/menu/categories/$types.js';
	import { CATEGORY_KINDS } from '#lib/domain/categories.ts';
	import { sectionOf, type CategoryList } from '#lib/domain/month.ts';
	import type { ListPlace, ListResult } from '#lib/settings-lists.ts';
	import type { CategoryFormValues } from '#lib/settings-forms.ts';
	import CategoryForm from './CategoryForm.svelte';
	import ConfirmAction from './ConfirmAction.svelte';
	import SettingsGroup from './SettingsGroup.svelte';
	import SettingsRow from './SettingsRow.svelte';
	import { cardClass, primaryButtonClass } from './styles.ts';

	interface Props {
		categories: PageData['categories'];
		isAdding: boolean;
		editingId: number | null;
		/** What the last save here returned. */
		result: ListResult<CategoryFormValues> | null | undefined;
		place: ListPlace;
		/** Beside the other list on desktop: smaller, under a heading of its own with the Add link. */
		isCompact?: boolean;
	}

	let {
		categories,
		isAdding: asksToAdd,
		editingId: openId,
		result,
		place,
		isCompact = false
	}: Props = $props();

	const uid = $props.id();
	const level = $derived(isCompact ? 3 : 2);

	// A failed save comes back without `add` or `edit` in the address when JavaScript is off
	const isAdding = $derived(asksToAdd || result?.failed?.id === null);
	const editingId = $derived(result?.failed?.id ?? openId);

	const active = $derived(categories.filter((c) => c.active));
	const inList = (list: CategoryList) => active.filter((c) => sectionOf(c) === list);
	const groups = $derived(
		[
			{ title: 'Expenses', categories: inList('expenses') },
			{ title: 'Income', categories: inList('income') },
			{ title: 'Other', categories: [...inList('saving'), ...inList('uncounted')] },
			{ title: 'Archived', categories: categories.filter((c) => !c.active) }
		].filter((group) => group.categories.length > 0)
	);

	const failedValues = (id: number | null) =>
		result?.failed?.id === id ? result.failed.values : null;
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- the page resolves it -->
{#if isAdding}
	<section aria-labelledby="{uid}-add" class="{cardClass} p-4">
		<svelte:element this={`h${level}`} id="{uid}-add" class="mb-4 text-lg font-medium">
			Add a category
		</svelte:element>
		<CategoryForm
			action="{place.action}create"
			cancelHref={place.href}
			initial={failedValues(null) ?? { name: '', kind: '', countsTowardTotals: true }}
			errors={failedValues(null) ? result?.errors : undefined}
		/>
	</section>
{:else if !isCompact}
	<a href={place.addHref} class={primaryButtonClass}> Add a category </a>
{/if}

{#each groups as { title, categories } (title)}
	<SettingsGroup {title} {isCompact}>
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
				href={isOpen ? place.href : place.editHref(category.id)}
				{isOpen}
				{isCompact}
			>
				<CategoryForm
					action="{place.action}update"
					cancelHref={place.href}
					{category}
					initial={failedValues(category.id) ?? category}
					errors={failedValues(category.id) ? result?.errors : undefined}
				/>
				<div class="flex justify-end gap-3">
					{#if category.active}
						<ConfirmAction
							action="{place.action}archive"
							id={category.id}
							verb="Archive"
							question="Archive {category.name}?"
							explanation="It will disappear from forms, and from months without transactions in it. Its history is kept, and you can restore it here."
						/>
					{:else}
						<ConfirmAction
							action="{place.action}restore"
							id={category.id}
							verb="Restore"
							question="Restore {category.name}?"
							explanation="It will be offered in forms and shown in every month again."
						/>
					{/if}
					{#if !category.isUsed}
						<ConfirmAction
							action="{place.action}delete"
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
