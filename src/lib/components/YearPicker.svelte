<script lang="ts">
	import { resolve } from '$app/paths';
	import PeriodPicker from './PeriodPicker.svelte';

	interface Props {
		/** The year being shown. */
		applied: number;
		/** Null at the ends of the calendar. */
		previous: number | null;
		next: number | null;
		years: number[];
	}

	let { applied, previous, next, years }: Props = $props();

	const text = (year: number | null) => (year === null ? null : String(year));
</script>

<PeriodPicker
	unit="year"
	path={resolve('/(app)/year')}
	applied={String(applied)}
	previous={text(previous)}
	next={text(next)}
>
	{#each years as year (year)}
		<option value={String(year)}>{year}</option>
	{/each}
</PeriodPicker>
