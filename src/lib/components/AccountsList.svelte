<script lang="ts">
	import type { PageData } from '../../routes/(app)/menu/accounts/$types.js';
	import { ACCOUNT_TYPES } from '#lib/domain/accounts.ts';
	import type { ListPlace, ListResult } from '#lib/settings-lists.ts';
	import type { AccountFormValues } from '#lib/settings-forms.ts';
	import AccountForm from './AccountForm.svelte';
	import ConfirmAction from './ConfirmAction.svelte';
	import SettingsGroup from './SettingsGroup.svelte';
	import SettingsRow from './SettingsRow.svelte';
	import { cardClass, primaryButtonClass } from './styles.ts';

	interface Props {
		accounts: PageData['accounts'];
		isAdding: boolean;
		editingId: number | null;
		/** What the last save here returned. */
		result: ListResult<AccountFormValues> | null | undefined;
		place: ListPlace;
		/** Beside the other list on desktop: smaller, under a heading of its own with the Add link. */
		isCompact?: boolean;
	}

	let {
		accounts,
		isAdding: asksToAdd,
		editingId: openId,
		result,
		place,
		isCompact = false
	}: Props = $props();

	const uid = $props.id();
	const level = $derived(isCompact ? 3 : 2);

	type Account = Props['accounts'][number];

	// A failed save comes back without `add` or `edit` in the address when JavaScript is off
	const isAdding = $derived(asksToAdd || result?.failed?.id === null);
	const editingId = $derived(result?.failed?.id ?? openId);

	const groups = $derived(
		[
			{
				title: 'Your accounts',
				accounts: accounts.filter((a) => a.active && a.type !== 'external')
			},
			{
				title: 'External accounts',
				accounts: accounts.filter((a) => a.active && a.type === 'external')
			},
			{ title: 'Archived', accounts: accounts.filter((a) => !a.active) }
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
		result?.failed?.id === id ? result.failed.values : null;
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- the page resolves it -->
{#if isAdding}
	<section aria-labelledby="{uid}-add" class="{cardClass} p-4">
		<svelte:element this={`h${level}`} id="{uid}-add" class="mb-4 text-lg font-medium">
			Add an account
		</svelte:element>
		<AccountForm
			action="{place.action}create"
			cancelHref={place.href}
			initial={failedValues(null) ?? { name: '', type: '', provider: '', ownerLabel: '' }}
			errors={failedValues(null) ? result?.errors : undefined}
		/>
	</section>
{:else if !isCompact}
	<a href={place.addHref} class={primaryButtonClass}>Add an account</a>
{/if}

{#each groups as { title, accounts } (title)}
	<SettingsGroup {title} {isCompact}>
		{#each accounts as account (account.id)}
			{const isOpen = $derived(account.id === editingId)}
			<SettingsRow
				id="account-{account.id}"
				name={account.name}
				details={[detailText(account)]}
				href={isOpen ? place.href : place.editHref(account.id)}
				{isOpen}
				{isCompact}
			>
				<AccountForm
					action="{place.action}update"
					cancelHref={place.href}
					{account}
					initial={failedValues(account.id) ?? {
						name: account.name,
						type: account.type,
						provider: account.provider ?? '',
						ownerLabel: account.ownerLabel ?? ''
					}}
					errors={failedValues(account.id) ? result?.errors : undefined}
				/>
				<div class="flex justify-end gap-3">
					{#if account.active}
						<ConfirmAction
							action="{place.action}archive"
							id={account.id}
							verb="Archive"
							question="Archive {account.name}?"
							explanation={archiveText(account)}
						/>
					{:else}
						<ConfirmAction
							action="{place.action}restore"
							id={account.id}
							verb="Restore"
							question="Restore {account.name}?"
							explanation="It will be offered in forms again."
						/>
					{/if}
					{#if !account.isUsed}
						<ConfirmAction
							action="{place.action}delete"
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
