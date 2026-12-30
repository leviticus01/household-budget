<script lang="ts" generics="T extends Account & { name: string; active: boolean }">
	import type { Account } from '#lib/domain/types.ts';

	interface Props {
		accounts: T[];
		isDisabled?: (account: T) => boolean;
	}

	let { accounts, isDisabled = () => false }: Props = $props();

	const own = $derived(accounts.filter((a) => a.type !== 'external'));
	const external = $derived(accounts.filter((a) => a.type === 'external'));
</script>

{#snippet options(group: T[])}
	{#each group as account (account.id)}
		<option value={String(account.id)} disabled={isDisabled(account)}>
			{account.name}{account.active ? '' : ' (archived)'}
		</option>
	{/each}
{/snippet}

{#if external.length > 0}
	<optgroup label="Your accounts">{@render options(own)}</optgroup>
	<optgroup label="External accounts">{@render options(external)}</optgroup>
{:else}
	{@render options(own)}
{/if}
