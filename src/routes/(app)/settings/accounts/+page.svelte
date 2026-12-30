<script lang="ts">
	import { resolve } from '$app/paths';
	import AccountForm from '#lib/components/AccountForm.svelte';
	import ConfirmAction from '#lib/components/ConfirmAction.svelte';
	import Notice from '#lib/components/Notice.svelte';
	import SettingsGroup from '#lib/components/SettingsGroup.svelte';
	import SettingsHeading from '#lib/components/SettingsHeading.svelte';
	import SettingsRow from '#lib/components/SettingsRow.svelte';
	import { cardClass, primaryButtonClass } from '#lib/components/styles.ts';
	import { ACCOUNT_TYPES } from '#lib/domain/accounts.ts';
	import { pageTitle } from '#lib/page-title.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	type Account = PageProps['data']['accounts'][number];

	const PAGE = resolve('/(app)/settings/accounts');

	// A failed save comes back without `add` or `edit` in the address when JavaScript is off
	const isAdding = $derived(data.isAdding || form?.failed?.id === null);
	const editingId = $derived(form?.failed?.id ?? data.editingId);

	const groups = $derived(
		[
			{
				title: 'Your accounts',
				accounts: data.accounts.filter((a) => a.active && a.type !== 'external')
			},
			{
				title: 'External accounts',
				accounts: data.accounts.filter((a) => a.active && a.type === 'external')
			},
			{ title: 'Archived', accounts: data.accounts.filter((a) => !a.active) }
		].filter((group) => group.accounts.length > 0)
	);

	function detailText({ type, provider, ownerLabel }: Account): string {
		return [ACCOUNT_TYPES[type], provider, ownerLabel].filter(Boolean).join(' · ');
	}

	function archiveText({ type }: Account): string {
		const places = type === 'external' ? 'forms' : 'forms and the Accounts card, past months too';
		return `It will disappear from ${places}. Its history is kept, and you can restore it here.`;
	}

	const failedValues = (id: number | null) =>
		form?.failed && form.failed.id === id ? form.failed.values : null;
</script>

<svelte:head>
	<title>{pageTitle('Accounts')}</title>
</svelte:head>

<SettingsHeading title="Accounts" />
<Notice result={form} />

{#if isAdding}
	<section aria-labelledby="add" class="{cardClass} p-4">
		<h2 id="add" class="mb-4 text-lg font-medium">Add an account</h2>
		<AccountForm
			action="?/create"
			cancelHref={PAGE}
			initial={failedValues(null) ?? { name: '', type: '', provider: '', ownerLabel: '' }}
			errors={failedValues(null) ? form?.errors : undefined}
		/>
	</section>
{:else}
	<a href={resolve('/(app)/settings/accounts?add=1')} class={primaryButtonClass}>Add an account</a>
{/if}

{#each groups as { title, accounts } (title)}
	<SettingsGroup {title}>
		{#each accounts as account (account.id)}
			{const isOpen = $derived(account.id === editingId)}
			<SettingsRow
				id="account-{account.id}"
				name={account.name}
				details={[detailText(account)]}
				href={isOpen ? PAGE : `${PAGE}?edit=${account.id}`}
				{isOpen}
			>
				<AccountForm
					action="?/update"
					cancelHref={PAGE}
					{account}
					initial={failedValues(account.id) ?? {
						name: account.name,
						type: account.type,
						provider: account.provider ?? '',
						ownerLabel: account.ownerLabel ?? ''
					}}
					errors={failedValues(account.id) ? form?.errors : undefined}
				/>
				<div class="flex justify-end gap-3">
					{#if account.active}
						<ConfirmAction
							action="?/archive"
							id={account.id}
							verb="Archive"
							question="Archive {account.name}?"
							explanation={archiveText(account)}
						/>
					{:else}
						<ConfirmAction
							action="?/restore"
							id={account.id}
							verb="Restore"
							question="Restore {account.name}?"
							explanation="It will be offered in forms again."
						/>
					{/if}
					{#if !account.isUsed}
						<ConfirmAction
							action="?/delete"
							id={account.id}
							verb="Delete"
							question="Delete {account.name}?"
							explanation="This can't be undone."
							isDestructive
						/>
					{/if}
				</div>
			</SettingsRow>
		{/each}
	</SettingsGroup>
{/each}
