<script lang="ts">
	import { enhance } from '$app/forms';
	import { untrack, type Snippet } from 'svelte';
	import { fromAction } from 'svelte/attachments';
	import Field from '#lib/components/Field.svelte';
	import { FormSave } from '#lib/components/form-save.svelte.ts';
	import Notice from '#lib/components/Notice.svelte';
	import SettingsHeading from '#lib/components/SettingsHeading.svelte';
	import { cardClass, inputClass, primaryButtonClass } from '#lib/components/styles.ts';
	import Switch from '#lib/components/Switch.svelte';
	import {
		PAGE_SECTIONS,
		SECTION_TITLES,
		YEAR_SECTIONS,
		YEAR_SECTION_TITLES,
		yearFieldName,
		type PageSection,
		type YearSection
	} from '#lib/domain/page-sections.ts';
	import { EXPENSE_FIGURES, HOME_SCREENS, THEMES } from '#lib/domain/preferences.ts';
	import { pageTitle } from '#lib/page-title.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const isOpen = $state(
		untrack(
			() =>
				Object.fromEntries(
					PAGE_SECTIONS.map((section) => [section, data.open.includes(section)])
				) as Record<PageSection, boolean>
		)
	);

	const isYearOpen = $state(
		untrack(
			() =>
				Object.fromEntries(
					YEAR_SECTIONS.map((section) => [section, data.openYear.includes(section)])
				) as Record<YearSection, boolean>
		)
	);

	const start = untrack(() => data.preferences);
	let advancedMode = $state(start.advancedMode);
	// These start undefined to keep choices made before Svelte starts; see TransactionForm
	let theme = $state<string>();
	let homeScreen = $state<string>();
	let expenseFigure = $state<string>();

	const save = new FormSave(
		'This may not have been saved. Check your connection, then reload the page.'
	);
</script>

<svelte:head>
	<title>{pageTitle('Display')}</title>
</svelte:head>

<SettingsHeading title="Display" />
<p class="text-stone-600 dark:text-stone-400">Only for you, on all your devices.</p>
<Notice result={save.problem ? { problem: save.problem } : form} />

<form
	method="POST"
	class="{cardClass} flex flex-col gap-5 p-4"
	{@attach fromAction(enhance, () => save.submit)}
>
	<Field label="Theme">
		{#snippet control(attributes)}
			<select
				{...attributes}
				name="theme"
				bind:value={theme}
				defaultValue={start.theme}
				class={inputClass}
			>
				{#each Object.entries(THEMES) as [value, label] (value)}
					<option {value}>{label}</option>
				{/each}
			</select>
		{/snippet}
	</Field>
	<Field label="Home screen">
		{#snippet control(attributes)}
			<select
				{...attributes}
				name="homeScreen"
				bind:value={homeScreen}
				defaultValue={start.homeScreen}
				class={inputClass}
			>
				{#each Object.entries(HOME_SCREENS) as [value, { title }] (value)}
					<option {value}>{title}</option>
				{/each}
			</select>
		{/snippet}
	</Field>
	<Field label="Show expenses as">
		{#snippet control(attributes)}
			<select
				{...attributes}
				name="expenseFigure"
				bind:value={expenseFigure}
				defaultValue={start.expenseFigure}
				class={inputClass}
			>
				{#each Object.entries(EXPENSE_FIGURES) as [value, label] (value)}
					<option {value}>{label}</option>
				{/each}
			</select>
		{/snippet}
	</Field>
	<Switch
		name="advancedMode"
		label="Advanced mode"
		help="More figures, such as the spending pie chart and percentages of income, and controls to rearrange cards and leave Reimbursable out of the surplus. When off, Reimbursable always counts."
		bind:checked={advancedMode}
	/>
	{#snippet cards(title: string, switches: Snippet)}
		<fieldset class="border-t border-stone-200 pt-4 dark:border-stone-800">
			<legend class="sr-only">{title}</legend>
			<p aria-hidden="true" class="mb-3 text-sm text-stone-600 dark:text-stone-400">{title}</p>
			<div class="flex flex-col gap-4">{@render switches()}</div>
		</fieldset>
	{/snippet}
	{#snippet monthSwitches()}
		{#each data.sections as section (section)}
			<Switch name={section} label={SECTION_TITLES[section]} bind:checked={isOpen[section]} />
		{/each}
	{/snippet}
	{#snippet yearSwitches()}
		{#each data.yearSections as section (section)}
			<Switch
				name={yearFieldName(section)}
				label={YEAR_SECTION_TITLES[section]}
				bind:checked={isYearOpen[section]}
			/>
		{/each}
	{/snippet}
	{@render cards('Cards that start open on the month page', monthSwitches)}
	{@render cards('Cards that start open on the year page', yearSwitches)}
	<button disabled={save.submitting} class={primaryButtonClass}>
		{save.submitting ? 'Saving…' : 'Save'}
	</button>
</form>
