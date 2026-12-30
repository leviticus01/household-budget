<script lang="ts">
	import { resolve } from '$app/paths';
	import { onMount } from 'svelte';
	import { readDraft } from '#lib/audit-draft.ts';
	import AuditSummary from '#lib/components/AuditSummary.svelte';
	import ConfirmAction from '#lib/components/ConfirmAction.svelte';
	import Notice from '#lib/components/Notice.svelte';
	import SettingsGroup from '#lib/components/SettingsGroup.svelte';
	import SettingsHeading from '#lib/components/SettingsHeading.svelte';
	import SettingsRow from '#lib/components/SettingsRow.svelte';
	import { primaryButtonClass } from '#lib/components/styles.ts';
	import { formatCents } from '#lib/domain/money.ts';
	import { pageTitle } from '#lib/page-title.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	// Only the browser knows about an unfinished one
	let hasDraft = $state(false);
	onMount(() => {
		hasDraft = readDraft() !== null;
	});

	type Audit = PageProps['data']['audits'][number];

	const PAGE = resolve('/(app)/settings/audits');

	function resultText({ figures: { differenceCents: cents } }: Audit): string {
		if (cents === null) return 'No running total';
		if (cents === 0) return 'Matched';
		return `${formatCents(Math.abs(cents))} ${cents > 0 ? 'more' : 'less'}`;
	}

	function decisionText({ figures, startCents, newStartCents, monthName }: Audit): string | null {
		if (figures.differenceCents === 0) return null;
		if (newStartCents === null) return `${monthName}'s starting balance was left as it was.`;
		const to = formatCents(newStartCents);
		return startCents === null
			? `${monthName}'s starting balance was set to ${to}.`
			: `${monthName}'s starting balance was changed from ${formatCents(startCents)} to ${to}.`;
	}
</script>

<svelte:head>
	<title>{pageTitle('Audits')}</title>
</svelte:head>

{#snippet items(title: string, list: Audit['balances'])}
	<div>
		<h3 class="font-medium">{title}</h3>
		<ul class="tabular-nums">
			{#each list as { position, label, detail, cents } (position)}
				<li class="flex justify-between gap-3 py-1">
					<span class="min-w-0 wrap-anywhere">
						{label}
						{#if detail}
							<span class="block text-sm text-stone-600 dark:text-stone-400">{detail}</span>
						{/if}
					</span>
					<span class="shrink-0">{formatCents(cents)}</span>
				</li>
			{/each}
		</ul>
	</div>
{/snippet}

<SettingsHeading title="Audits" />
<Notice result={form} />

<p class="text-stone-600 dark:text-stone-400">
	An audit compares this month's running total with the real balances of your checking accounts and
	credit cards.
</p>
<a href={resolve('/(app)/settings/audits/new')} class={primaryButtonClass}>
	{hasDraft ? 'Continue your audit' : 'Start an audit'}
</a>

{#if data.audits.length > 0}
	<SettingsGroup title="Saved audits">
		{#each data.audits as audit (audit.id)}
			{const isOpen = $derived(audit.id === data.openId)}
			{const decision = $derived(decisionText(audit))}
			<SettingsRow
				id="audit-{audit.id}"
				name={audit.day}
				value={resultText(audit)}
				details={[
					`By ${audit.createdBy}${audit.newStartCents === null ? '' : ' · starting balance updated'}`
				]}
				href={isOpen ? PAGE : `${PAGE}?open=${audit.id}`}
				{isOpen}
			>
				<AuditSummary figures={audit.figures} monthName={audit.monthName} />
				{#if decision}<p>{decision}</p>{/if}
				{@render items('Balances', audit.balances)}
				{#if audit.pending.length > 0}{@render items('Pending', audit.pending)}{/if}
				<div class="flex justify-end">
					<ConfirmAction
						action="?/delete"
						id={audit.id}
						verb="Delete"
						question="Delete this audit?"
						explanation="The one from {audit.day}. This can't be undone. The starting balance stays as it is now."
						isDestructive
					/>
				</div>
			</SettingsRow>
		{/each}
	</SettingsGroup>
{/if}
