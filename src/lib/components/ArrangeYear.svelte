<script lang="ts">
	import type { Snippet } from 'svelte';
	import { YEAR_SECTION_TITLES, type YearSection } from '#lib/domain/page-sections.ts';
	import SortableList from './SortableList.svelte';
	import { cardClass } from './styles.ts';

	interface Props {
		sections: YearSection[];
		year: number;
	}

	let { sections, year }: Props = $props();
</script>

<SortableList
	items={sections}
	keyOf={(section: YearSection) => section}
	nameOf={(section: YearSection) => `${YEAR_SECTION_TITLES[section]} card`}
	action="?year={year}&arrange=1&/orderSections"
	listClass="flex flex-col gap-3"
	itemClass="{cardClass} flex items-center gap-2 py-1 pr-2 pl-4"
>
	{#snippet children(section: YearSection, handle: Snippet)}
		<h2 class="min-w-0 flex-1 text-lg font-medium">{YEAR_SECTION_TITLES[section]}</h2>
		{@render handle()}
	{/snippet}
</SortableList>
