<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { Category } from '#lib/domain/types.ts';
	import SortableList from './SortableList.svelte';

	interface Props {
		/** One list's categories, in order. */
		categories: Category[];
		/** YYYY-MM */
		month: string;
	}

	let { categories, month }: Props = $props();
</script>

<SortableList
	items={categories}
	keyOf={(category: Category) => category.id}
	nameOf={(category: Category) => category.name}
	action="?month={month}&arrange=1&/orderCategories"
	listClass="divide-y divide-stone-200 dark:divide-stone-800"
	itemClass="flex items-center gap-2 bg-white py-1 pr-2 pl-4 dark:bg-stone-900"
>
	{#snippet children(category: Category, handle: Snippet)}
		<span class="min-w-0 flex-1 font-medium wrap-anywhere">
			{category.name}{category.active ? '' : ' (archived)'}
		</span>
		{@render handle()}
	{/snippet}
</SortableList>
