<script lang="ts">
	import { enhance } from '$app/forms';
	import { fromAction } from 'svelte/attachments';
	import Field from '#lib/components/Field.svelte';
	import { FormSave } from '#lib/components/form-save.svelte.ts';
	import Notice from '#lib/components/Notice.svelte';
	import MenuHeading from '#lib/components/MenuHeading.svelte';
	import { cardClass, settingsInputClass, settingsButtonClass } from '#lib/components/styles.ts';
	import { pageTitle } from '#lib/page-title.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	let currentPassword = $state('');
	let newPassword = $state('');
	let repeatedPassword = $state('');

	const save = new FormSave(
		'Your password may not have been changed. Check your connection, then try again.',
		() => {
			currentPassword = '';
			newPassword = '';
			repeatedPassword = '';
		}
	);
</script>

<svelte:head>
	<title>{pageTitle('User')}</title>
</svelte:head>

<MenuHeading title="User" />
<Notice result={save.problem ? { problem: save.problem } : form} />

<form
	method="POST"
	class="{cardClass} flex flex-col gap-4 p-4 lg:gap-3 lg:p-3"
	{@attach fromAction(enhance, () => save.submit)}
>
	<h2 class="text-lg font-medium lg:text-base">Password</h2>
	<!-- Tells password managers whose password this is -->
	<input type="text" autocomplete="username" value={data.username} readonly hidden />
	<Field label="Current password" error={form?.errors?.currentPassword}>
		{#snippet control(attributes)}
			<input
				{...attributes}
				type="password"
				name="currentPassword"
				bind:value={currentPassword}
				required
				autocomplete="current-password"
				class={settingsInputClass}
			/>
		{/snippet}
	</Field>
	<Field label="New password" error={form?.errors?.newPassword}>
		{#snippet control(attributes)}
			<input
				{...attributes}
				type="password"
				name="newPassword"
				bind:value={newPassword}
				required
				autocomplete="new-password"
				class={settingsInputClass}
			/>
		{/snippet}
	</Field>
	<Field label="New password again" error={form?.errors?.repeatedPassword}>
		{#snippet control(attributes)}
			<input
				{...attributes}
				type="password"
				name="repeatedPassword"
				bind:value={repeatedPassword}
				required
				autocomplete="new-password"
				class={settingsInputClass}
			/>
		{/snippet}
	</Field>
	<p class="text-sm text-stone-600 dark:text-stone-400">
		At least 8 characters. Changing it signs you out everywhere except here.
	</p>
	<button disabled={save.submitting} class={settingsButtonClass}>
		{save.submitting ? 'Changing…' : 'Change password'}
	</button>
</form>
