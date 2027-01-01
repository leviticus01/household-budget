<script lang="ts">
	import type { Outlook } from '#lib/domain/expected.ts';
	import { progressPercent } from '#lib/domain/month.ts';

	interface Props {
		actualCents: number;
		plannedCents: number;
		/** Marks spending as over budget. */
		isOver?: boolean;
		/** What is still expected, shown after the real part in a lighter color. */
		outlook?: Outlook;
		/** For income, where more than planned is good. */
		isIncome?: boolean;
		/** Thinner, for tables. */
		isThin?: boolean;
	}

	let {
		actualCents,
		plannedCents,
		isOver = false,
		outlook,
		isIncome = false,
		isThin = false
	}: Props = $props();

	const real = $derived(progressPercent(actualCents, plannedCents));
	const withExpected = $derived(
		outlook ? progressPercent(outlook.actualCents, outlook.plannedCents) : 0
	);
	const willBeOver = $derived(
		!isIncome && outlook !== undefined && outlook.actualCents > outlook.plannedCents
	);
</script>

<!-- The text around the bar says the same thing -->
<span
	aria-hidden="true"
	class={[
		'flex overflow-hidden rounded-full bg-stone-200 dark:bg-stone-700',
		isThin ? 'mt-0.5 h-1' : 'my-1.5 h-2'
	]}
>
	<span
		class={[
			'block h-full rounded-full',
			isOver ? 'bg-red-700 dark:bg-red-500' : 'bg-emerald-700 dark:bg-emerald-500'
		]}
		style:width="{real}%"
	></span>
	{#if withExpected > real}
		<span
			data-expected={willBeOver ? 'over' : 'within'}
			class={[
				'block h-full rounded-full',
				willBeOver ? 'bg-red-300 dark:bg-red-300' : 'bg-emerald-300 dark:bg-emerald-200'
			]}
			style:width="{withExpected - real}%"
		></span>
	{/if}
</span>
