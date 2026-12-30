<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { MonthSummary } from '#lib/domain/month.ts';
	import { SECTION_TITLES, type PageSection } from '#lib/domain/page-sections.ts';
	import type { Category } from '#lib/domain/types.ts';
	import ArrangeCategories from './ArrangeCategories.svelte';
	import SortableList from './SortableList.svelte';
	import { cardClass, subheadingClass } from './styles.ts';

	interface Props {
		sections: PageSection[];
		summary: MonthSummary;
		/** YYYY-MM */
		month: string;
	}

	let { sections, summary, month }: Props = $props();

	const uid = $props.id();

	// Cards start closed, which makes them short enough to drag past each other
	let opened = $state<Partial<Record<PageSection, boolean>>>({});

	/** The lists of categories inside a card. Categories can't leave their list. */
	function listsIn(section: PageSection): { title?: string; categories: Category[] }[] {
		const categories = (rows: { category: Category }[]) => rows.map((r) => r.category);
		const lists = {
			overview: [],
			expenses: [{ categories: categories(summary.expenses) }],
			income: [{ categories: categories(summary.income) }],
			other: [
				{ title: 'Set aside', categories: categories(summary.saving) },
				{ title: 'Not counted', categories: categories(summary.uncounted) }
			],
			accounts: []
		}[section];
		return lists.filter((list) => list.categories.length > 0);
	}
</script>

<SortableList
	items={sections}
	keyOf={(section: PageSection) => section}
	nameOf={(section: PageSection) => `${SECTION_TITLES[section]} card`}
	action="?month={month}&arrange=1&/orderSections"
	listClass="flex flex-col gap-3"
	itemClass={cardClass}
>
	{#snippet children(section: PageSection, handle: Snippet)}
		{const lists = $derived(listsIn(section))}
		<section aria-labelledby="{uid}-{section}">
			<div class="flex items-center gap-2 py-1 pr-2 pl-4">
				<h2 id="{uid}-{section}" class="min-w-0 flex-1 text-lg font-medium">
					{#if lists.length > 0}
						<button
							type="button"
							aria-expanded={opened[section] ?? false}
							aria-controls="{uid}-{section}-lists"
							onclick={() => (opened[section] = !opened[section])}
							class="flex min-h-11 w-full items-center gap-2 text-left"
						>
							<svg
								viewBox="0 0 12 12"
								class={['size-3 fill-current', opened[section] && 'rotate-90']}
								aria-hidden="true"
							>
								<path d="M2 0l9 6-9 6z" />
							</svg>
							{SECTION_TITLES[section]}
						</button>
					{:else}
						<span class="flex min-h-11 items-center pl-5">{SECTION_TITLES[section]}</span>
					{/if}
				</h2>
				{@render handle()}
			</div>
			<!-- Hidden rather than removed, so a closed card remembers its new order -->
			<div
				id="{uid}-{section}-lists"
				hidden={!opened[section]}
				class="overflow-hidden rounded-b-xl border-t border-stone-200 dark:border-stone-800"
			>
				{#each lists as { title, categories } (title)}
					{#if title}<h3 class={subheadingClass}>{title}</h3>{/if}
					<ArrangeCategories {categories} {month} />
				{/each}
			</div>
		</section>
	{/snippet}
</SortableList>
