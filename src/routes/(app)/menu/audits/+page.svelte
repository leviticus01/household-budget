<script lang="ts">
	import { resolve } from '$app/paths';
	import { onMount } from 'svelte';
	import { readDraft } from '#lib/audit-draft.ts';
	import AuditSummary from '#lib/components/AuditSummary.svelte';
	import ConfirmAction from '#lib/components/ConfirmAction.svelte';
	import Notice from '#lib/components/Notice.svelte';
	import SettingsGroup from '#lib/components/SettingsGroup.svelte';
	import MenuHeading from '#lib/components/MenuHeading.svelte';
	import SettingsRow from '#lib/components/SettingsRow.svelte';
	import { useWideWindow } from '#lib/components/wide-window.svelte.ts';
	import { cardClass, primaryButtonClass } from '#lib/components/styles.ts';
	import { formatCents } from '#lib/domain/money.ts';
	import { pageTitle } from '#lib/page-title.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	// Only the browser knows about an unfinished one
	let hasDraft = $state(false);
	onMount(() => {
		hasDraft = readDraft() !== null;
	});

	// On desktop the list stays beside the open one, which starts as the newest
	const wide = useWideWindow();
	const shown = $derived(data.audits.find((a) => a.id === data.openId) ?? data.audits.at(0));

	type Audit = PageProps['data']['audits'][number];

	const PAGE = resolve('/(app)/menu/audits');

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

{#snippet details(audit: Audit)}
	{const decision = $derived(decisionText(audit))}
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
{/snippet}

{#snippet start()}
	<a href={resolve('/(app)/menu/audits/new')} class={primaryButtonClass}>
		{hasDraft ? 'Continue your audit' : 'Start an audit'}
	</a>
{/snippet}

<MenuHeading title="Audits">
	{#if wide.isWide}{@render start()}{/if}
</MenuHeading>
<Notice result={form} />

<p class="text-stone-600 dark:text-stone-400">
	An audit compares this month's running total with the real balances of your checking accounts and
	credit cards.
</p>
{#if !wide.isWide}{@render start()}{/if}

{#if wide.isWide && shown}
	<div class="@container">
		<div class="grid items-start gap-4 @min-[40rem]:grid-cols-[16rem_minmax(0,1fr)]">
			<nav aria-label="Saved audits" class="{cardClass} overflow-hidden">
				<ul class="divide-y divide-stone-200 text-sm dark:divide-stone-800">
					{#each data.audits as audit (audit.id)}
						<li>
							<a
								href={resolve(`/(app)/menu/audits?open=${audit.id}`)}
								data-sveltekit-reset="false"
								aria-current={audit.id === shown.id ? 'true' : undefined}
								class="block px-4 py-2 -outline-offset-2 hover:bg-stone-100 aria-[current]:bg-emerald-50 dark:hover:bg-stone-800 dark:aria-[current]:bg-emerald-950"
							>
								<span class="block font-medium">{audit.day}</span>
								<span class="flex flex-wrap justify-between gap-x-3">
									<span class="text-stone-600 dark:text-stone-400">By {audit.createdBy}</span>
									<span class="tabular-nums">{resultText(audit)}</span>
								</span>
							</a>
						</li>
					{/each}
				</ul>
			</nav>
			{#key shown.id}
				<section
					aria-labelledby="shown"
					class="{cardClass} flex max-w-2xl min-w-0 flex-col gap-4 p-4"
				>
					<div>
						<h2 id="shown" class="text-lg font-medium">{shown.day}</h2>
						<p class="text-sm text-stone-600 dark:text-stone-400">By {shown.createdBy}</p>
					</div>
					{@render details(shown)}
				</section>
			{/key}
		</div>
	</div>
{:else if data.audits.length > 0}
	<SettingsGroup title="Saved audits">
		{#each data.audits as audit (audit.id)}
			{const isOpen = $derived(audit.id === data.openId)}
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
				{@render details(audit)}
			</SettingsRow>
		{/each}
	</SettingsGroup>
{/if}
