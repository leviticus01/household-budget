<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { countsReimbursable, type Preferences } from '#lib/domain/preferences.ts';
	import SavedSwitch from './SavedSwitch.svelte';
	import { compactButtonClass } from './styles.ts';
	import type { Places } from './tab-places.svelte.ts';

	// What is changed often enough to have within reach of any page, in the desktop's menu

	let { preferences, places }: { preferences: Preferences; places: Places } = $props();

	// They follow what is saved, here or on the Display page, and change at once when clicked
	let showCharts = $derived(preferences.showCharts);
	let showExtraStats = $derived(preferences.showExtraStats);
	let showAddedBy = $derived(preferences.showAddedBy);
	let countReimbursable = $derived(countsReimbursable(preferences));

	const OVERVIEW = '/overview';
	const isInOverview = $derived(page.url.pathname === OVERVIEW);
	const isArranging = $derived(isInOverview && page.url.searchParams.has('arrange'));
	/** Overview at the month it shows, or was left at. */
	const arrangeHref = $derived.by(() => {
		const place = places.of(OVERVIEW);
		if (isArranging) return place;
		return `${place}${place.includes('?') ? '&' : '?'}arrange=1`;
	});

	const actionFor = (name: string) => resolve(`/(app)/menu/display?switch=${name}&/quick`);
</script>

<div
	role="group"
	aria-label="Quick display choices"
	class="mt-1 ml-3 flex flex-col gap-2 border-l border-stone-200 py-1 pr-2 pl-3 dark:border-stone-800"
>
	<SavedSwitch
		action={actionFor('showCharts')}
		name="showCharts"
		label="Charts"
		buttonText="Save"
		bind:checked={showCharts}
	/>
	<SavedSwitch
		action={actionFor('showExtraStats')}
		name="showExtraStats"
		label="Additional stats"
		buttonText="Save"
		bind:checked={showExtraStats}
	/>
	<SavedSwitch
		action={actionFor('showAddedBy')}
		name="showAddedBy"
		label="Added by"
		buttonText="Save"
		bind:checked={showAddedBy}
	/>
	<SavedSwitch
		action={resolve('/(app)/menu/display?/countReimbursable')}
		name="countReimbursable"
		label="Count Reimbursable"
		buttonText="Save"
		bind:checked={countReimbursable}
	/>
	<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the app is always at the root of its address -->
	<a href={arrangeHref} data-sveltekit-reset={!isInOverview} class="{compactButtonClass} w-full">
		{isArranging ? 'Done rearranging' : 'Rearrange categories'}
	</a>
</div>
