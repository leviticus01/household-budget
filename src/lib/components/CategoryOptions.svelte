<script lang="ts">
	import type { Category } from '#lib/domain/types.ts';

	let { categories }: { categories: Category[] } = $props();

	const isExpense = (c: Category) => c.kind === 'expense' && c.countsTowardTotals;
	const isIncome = (c: Category) => c.kind === 'income';

	const groups = $derived([
		{ label: 'Expenses', members: categories.filter(isExpense) },
		{ label: 'Income', members: categories.filter(isIncome) },
		{ label: 'Other', members: categories.filter((c) => !isExpense(c) && !isIncome(c)) }
	]);
</script>

{#each groups as { label, members } (label)}
	<optgroup {label}>
		{#each members as category (category.id)}
			<option value={String(category.id)}>
				{category.name}{category.active ? '' : ' (archived)'}
			</option>
		{/each}
	</optgroup>
{/each}
