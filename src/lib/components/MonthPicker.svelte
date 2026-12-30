<script lang="ts">
	import { resolve } from '$app/paths';
	import PeriodPicker from './PeriodPicker.svelte';

	interface Props {
		/** The month being shown, as YYYY-MM. */
		applied: string;
		/** Null at the ends of the calendar. */
		previous: string | null;
		next: string | null;
		years: { year: number; months: { value: string; label: string }[] }[];
	}

	let { applied, previous, next, years }: Props = $props();
</script>

<PeriodPicker unit="month" path={resolve('/(app)/month')} {applied} {previous} {next}>
	{#each years as { year, months } (year)}
		<optgroup label={String(year)}>
			{#each months as { value, label } (value)}
				<option {value}>{label}</option>
			{/each}
		</optgroup>
	{/each}
</PeriodPicker>
