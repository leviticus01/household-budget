<script lang="ts">
	import Field from '#lib/components/Field.svelte';
	import MenuHeading from '#lib/components/MenuHeading.svelte';
	import Notice from '#lib/components/Notice.svelte';
	import { cardClass, settingsButtonClass, settingsInputClass } from '#lib/components/styles.ts';
	import { pageTitle } from '#lib/page-title.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	let password = $state('');
</script>

<svelte:head>
	<title>{pageTitle('Export database')}</title>
</svelte:head>

<MenuHeading title="Export database" />
<Notice result={data.problem ? { problem: data.problem } : null} />

<!-- Not enhanced: the browser itself has to receive the file, and it stays on this page then -->
<form
	method="POST"
	action="/export/database"
	class="{cardClass} flex flex-col gap-4 p-4 lg:gap-3 lg:p-3"
	onsubmit={() => {
		// Once the browser has read it, so that it isn't left on the screen
		setTimeout(() => (password = ''));
	}}
>
	<p>
		Downloads a copy of the whole budget as one file: every transaction, account, category, budget
		and audit.
	</p>
	<ul class="flex list-disc flex-col gap-1 pl-5 text-sm text-stone-600 dark:text-stone-400">
		<li>Anyone who has the file can read your finances, so keep it somewhere private.</li>
		<li>Passwords are left out. After restoring it on the server, each person needs a new one.</li>
		<li>It is an extra copy. Keep the server's own backups too.</li>
	</ul>
	<!-- Tells password managers whose password this is -->
	<input type="text" autocomplete="username" value={data.username} readonly hidden />
	<Field label="Your password">
		{#snippet control(attributes)}
			<input
				{...attributes}
				type="password"
				name="password"
				bind:value={password}
				required
				autocomplete="current-password"
				class={settingsInputClass}
			/>
		{/snippet}
	</Field>
	<button class={settingsButtonClass}>Download</button>
</form>
