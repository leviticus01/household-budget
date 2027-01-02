<script lang="ts">
	import { enhance } from '$app/forms';
	import { untrack, type Snippet } from 'svelte';
	import { fromAction } from 'svelte/attachments';
	import Field from '#lib/components/Field.svelte';
	import { FormSave } from '#lib/components/form-save.svelte.ts';
	import Notice from '#lib/components/Notice.svelte';
	import MenuHeading from '#lib/components/MenuHeading.svelte';
	import { cardClass, settingsInputClass, settingsButtonClass } from '#lib/components/styles.ts';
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
	import {
		EXPENSE_FIGURES,
		HOME_SCREENS,
		SHOW_SWITCHES,
		SHOW_SWITCH_NAMES,
		THEMES,
		type ShowSwitch
	} from '#lib/domain/preferences.ts';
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
	const isShown = $state(
		Object.fromEntries(SHOW_SWITCH_NAMES.map((name) => [name, start[name]])) as Record<
			ShowSwitch,
			boolean
		>
	);
	/** On desktop, Display in the menu has these two. */
	const PHONE_ONLY: ShowSwitch[] = ['showRearrange', 'showReimbursableSwitch'];

	// The menu can change them while this page is open. Saving here must not undo that.
	let lastSaved = start;
	$effect(() => {
		const { preferences } = data;
		for (const name of SHOW_SWITCH_NAMES) {
			if (preferences[name] !== lastSaved[name]) isShown[name] = preferences[name];
		}
		lastSaved = preferences;
	});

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

<MenuHeading title="Display" />
<p class="text-stone-600 dark:text-stone-400">Only for you, on all your devices.</p>
<Notice result={save.problem ? { problem: save.problem } : form} />

<form
	method="POST"
	action="?/save"
	class="{cardClass} flex flex-col gap-5 p-4 lg:gap-3 lg:p-3"
	{@attach fromAction(enhance, () => save.submit)}
>
	<Field label="Theme">
		{#snippet control(attributes)}
			<select
				{...attributes}
				name="theme"
				bind:value={theme}
				defaultValue={start.theme}
				class={settingsInputClass}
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
				class={settingsInputClass}
			>
				{#each Object.entries(HOME_SCREENS) as [value, { title }] (value)}
					<option {value}>{title}</option>
				{/each}
			</select>
		{/snippet}
	</Field>
	<p class="-mt-4 text-sm text-stone-600 lg:-mt-2 lg:text-[0.8125rem] dark:text-stone-400">
		In a wide window, Month and Year both open Overview.
	</p>
	<!-- Hidden fields are still sent, so saving here on desktop keeps the phone's choices -->
	<div class="flex flex-col gap-5 lg:hidden">
		<Field label="Show expenses as">
			{#snippet control(attributes)}
				<select
					{...attributes}
					name="expenseFigure"
					bind:value={expenseFigure}
					defaultValue={start.expenseFigure}
					class={settingsInputClass}
				>
					{#each Object.entries(EXPENSE_FIGURES) as [value, label] (value)}
						<option {value}>{label}</option>
					{/each}
				</select>
			{/snippet}
		</Field>
		<p class="-mt-4 text-sm text-stone-600 lg:-mt-2 lg:text-[0.8125rem] dark:text-stone-400">
			This, and the cards that start open, are for the Month and Year pages. Overview, in a wide
			window, always shows all of it.
		</p>
	</div>
	{#snippet switchGroup(title: string, switches: Snippet)}
		<fieldset class="border-t border-stone-200 pt-4 lg:pt-3 dark:border-stone-800">
			<legend class="sr-only">{title}</legend>
			<p aria-hidden="true" class="mb-3 text-sm text-stone-600 lg:mb-2 dark:text-stone-400">
				{title}
			</p>
			<div class="flex flex-col gap-4 lg:gap-2">{@render switches()}</div>
		</fieldset>
	{/snippet}
	{#snippet showSwitches()}
		{#each SHOW_SWITCH_NAMES as name (name)}
			<div class={[PHONE_ONLY.includes(name) && 'lg:hidden']}>
				<Switch {name} {...SHOW_SWITCHES[name]} bind:checked={isShown[name]} />
			</div>
		{/each}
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
	{@render switchGroup('Show', showSwitches)}
	<p
		class="hidden border-t border-stone-200 pt-3 text-[0.8125rem] text-stone-600 lg:block dark:border-stone-800 dark:text-stone-400"
	>
		The rest is for the Month and Year pages, which a narrow window or a phone shows in place of
		Overview.
	</p>
	{@render switchGroup('Cards that start open on the month page', monthSwitches)}
	{@render switchGroup('Cards that start open on the year page', yearSwitches)}
	<button disabled={save.submitting} class={settingsButtonClass}>
		{save.submitting ? 'Saving…' : 'Save'}
	</button>
</form>
