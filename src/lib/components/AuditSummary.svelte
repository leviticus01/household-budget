<script lang="ts">
	import type { AuditFigures } from '#lib/domain/audit.ts';
	import { formatCents } from '#lib/domain/money.ts';

	interface Props {
		figures: AuditFigures;
		/** The month whose running total it is, such as "December 2026". */
		monthName: string;
	}

	let { figures, monthName }: Props = $props();

	const parts = $derived([
		{ label: 'Checking', cents: figures.checkingCents, isShown: true },
		{
			label: 'Pending in checking',
			cents: figures.pendingCheckingCents,
			isShown: figures.pendingCheckingCents !== 0
		},
		{ label: 'Credit cards', cents: figures.creditCents, isShown: true },
		{
			label: 'Pending on credit cards',
			cents: figures.pendingCreditCents,
			isShown: figures.pendingCreditCents !== 0
		}
	]);

	const verdict = $derived.by(() => {
		const cents = figures.differenceCents;
		if (cents === null)
			return `${monthName} has no starting balance yet, so it has no running total.`;
		if (cents === 0) return 'The running total matches your accounts.';
		return `Your accounts have ${formatCents(Math.abs(cents))} ${cents > 0 ? 'more' : 'less'} than the running total.`;
	});
</script>

<dl class="tabular-nums">
	{#each parts as { label, cents, isShown } (label)}
		{#if isShown}
			<div class="flex flex-wrap justify-between gap-x-3">
				<dt>{label}</dt>
				<dd class="ml-auto">{formatCents(cents)}</dd>
			</div>
		{/if}
	{/each}
	<div
		class="mt-1 flex flex-wrap justify-between gap-x-3 border-t border-stone-200 pt-1 font-medium dark:border-stone-800"
	>
		<dt>Checking minus credit</dt>
		<dd class="ml-auto">{formatCents(figures.actualCents)}</dd>
	</div>
	<div class="flex flex-wrap justify-between gap-x-3 font-medium">
		<dt>Running total</dt>
		<dd class="ml-auto">
			{figures.runningTotalCents === null ? 'Not set' : formatCents(figures.runningTotalCents)}
		</dd>
	</div>
</dl>
<p
	class={[
		'rounded-lg px-3 py-2',
		figures.differenceCents === 0
			? 'bg-emerald-50 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200'
			: 'bg-amber-50 text-amber-900 dark:bg-amber-950 dark:text-amber-200'
	]}
>
	{verdict}
</p>
