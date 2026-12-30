<script lang="ts">
	import { formatCents } from '#lib/domain/money.ts';
	import CollapsibleCard from './CollapsibleCard.svelte';

	interface Props {
		accounts: { id: number; name: string; moneyInCents: number; moneyOutCents: number }[];
		isOpen: boolean;
	}

	let { accounts, isOpen = $bindable() }: Props = $props();
</script>

{#snippet figure(label: string, cents: number)}
	<div class="flex flex-wrap justify-between gap-x-3">
		<dt class="text-stone-600 dark:text-stone-400">{label}</dt>
		<dd class="ml-auto">{formatCents(cents)}</dd>
	</div>
{/snippet}

<CollapsibleCard title="Accounts" bind:isOpen>
	<ul class="divide-y divide-stone-200 dark:divide-stone-800">
		{#each accounts as account (account.id)}
			<li class="px-4 py-3">
				<h3 class="font-medium wrap-anywhere">{account.name}</h3>
				<dl class="mt-2 flex flex-col gap-1 tabular-nums">
					{@render figure('Money in', account.moneyInCents)}
					{@render figure('Money out', account.moneyOutCents)}
				</dl>
			</li>
		{/each}
	</ul>
</CollapsibleCard>
