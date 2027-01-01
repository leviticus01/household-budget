<script lang="ts">
	import { refreshAll } from '$app/navigation';
	import { EMPTY_AUDIT } from '#lib/audit-form.ts';
	import AuditForm from '#lib/components/AuditForm.svelte';
	import MenuHeading from '#lib/components/MenuHeading.svelte';
	import { countsReimbursable } from '#lib/domain/preferences.ts';
	import { pageTitle } from '#lib/page-title.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	// Fetches the figures that are true now, to be checked before saving again
	$effect(() => {
		if (form?.problem) void refreshAll();
	});
</script>

<svelte:head>
	<title>{pageTitle('New audit')}</title>
</svelte:head>

<MenuHeading title="New audit" />

<AuditForm
	month={data.month}
	monthName={data.monthName}
	accounts={data.accounts}
	candidates={data.candidates}
	runningTotal={data.runningTotal}
	differsFromOverview={!countsReimbursable(data.preferences)}
	initial={form?.values ?? EMPTY_AUDIT}
	errors={form?.errors}
	problem={form?.problem}
/>
