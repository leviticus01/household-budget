<script lang="ts">
	import { resolve } from '$app/paths';
	import { formatDay } from '#lib/domain/dates.ts';
	import { formatCents } from '#lib/domain/money.ts';
	import { startingBalance, type MonthStart } from '#lib/domain/running-total.ts';
	import { savedStartValues, type StartFormValues } from '#lib/start-form.ts';
	import MonthStartForm from './MonthStartForm.svelte';
	import Notice from './Notice.svelte';

	interface Props {
		/** YYYY-MM */
		month: string;
		monthName: string;
		start: MonthStart;
		/** The month's surplus as shown. */
		surplusCents: number;
		/** Whether that surplus counts Reimbursable. */
		countReimbursable: boolean;
		/** The same with everything still expected by the month's end, while that is shown. */
		expected: { start: MonthStart; surplusCents: number; hasOpen: boolean } | null;
		isEditing: boolean;
		/** The page to stay on, resolved. */
		path?: string;
		/** What the last save or removal returned. */
		result: {
			message?: string;
			problem?: string;
			values?: StartFormValues;
			errors?: { month?: string; sizeCents?: string };
		} | null;
	}

	let {
		month,
		monthName,
		start,
		surplusCents,
		countReimbursable,
		expected,
		isEditing,
		path = resolve('/(app)/month'),
		result
	}: Props = $props();

	const balance = $derived(startingBalance(start, countReimbursable));
	const totalCents = $derived(balance && balance.cents + surplusCents + start.transferredCents);
	/** Null when nothing is expected this month and nothing was carried from earlier ones. */
	const expectedCents = $derived.by(() => {
		const opening = expected && startingBalance(expected.start, countReimbursable);
		if (!opening) return null;
		const cents = opening.cents + expected.surplusCents + expected.start.transferredCents;
		return expected.hasOpen || cents !== totalCents ? cents : null;
	});
	// A failed save comes back without `start` in the address when JavaScript is off
	const isOpen = $derived(isEditing || result?.errors !== undefined);

	/** Where an entered balance came from, when an audit set it or the previous month ended elsewhere. */
	const origin = $derived.by(() => {
		if (!balance?.isEntered) return null;
		const { cents, carriedCents } = balance;
		const how = start.auditDate ? `Changed by audit on ${formatDay(start.auditDate)}` : 'Entered';
		if (carriedCents === null || cents === carriedCents) return start.auditDate ? `${how}.` : null;
		const size = formatCents(Math.abs(cents - carriedCents));
		return `${how}. ${size} ${cents < carriedCents ? 'less' : 'more'} than the previous month's running total (${formatCents(carriedCents)})`;
	});

	let container: HTMLElement;

	/** Saving starts from the top of the page again, so go back to the figure. */
	function returnHere() {
		container.scrollIntoView({ block: 'center' });
		container.querySelector('a')?.focus({ preventScroll: true });
	}
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- the page resolves it -->
<div id="running-total" bind:this={container} class="mb-4">
	<p class="text-sm text-stone-600 dark:text-stone-400">Running total</p>
	<p
		class={[
			'text-3xl font-semibold tracking-tight tabular-nums',
			totalCents !== null && totalCents < 0 && 'text-red-800 dark:text-red-300'
		]}
	>
		{totalCents === null ? 'Not set' : formatCents(totalCents)}
	</p>
	{#if expectedCents !== null}
		<p
			class={[
				'text-sm tabular-nums',
				expectedCents < 0
					? 'font-medium text-red-800 dark:text-red-300'
					: 'text-stone-600 dark:text-stone-400'
			]}
		>
			Expected at month end: {formatCents(expectedCents)}
		</p>
	{/if}
	<dl class="mt-2 tabular-nums">
		<div class="grid grid-cols-[auto_1fr] gap-x-3">
			<dt class="flex items-center gap-1 self-start">
				Starting balance
				<!-- The margin keeps the area to tap large while the pen takes up little room -->
				<a
					href="{path}?month={month}{isOpen ? '' : '&start=1'}"
					data-sveltekit-reset="false"
					aria-expanded={isOpen}
					aria-label="Edit starting balance"
					class="-m-3.5 inline-flex size-11 items-center justify-center rounded-lg text-emerald-800 hover:bg-stone-100 dark:text-emerald-400 dark:hover:bg-stone-800"
				>
					<svg
						viewBox="0 0 24 24"
						class="size-4"
						fill="none"
						stroke="currentColor"
						stroke-width="2"
						stroke-linecap="round"
						stroke-linejoin="round"
						aria-hidden="true"
					>
						<path d="M4 20l1-5L16 4l4 4L9 19zM13.5 6.5l4 4" />
					</svg>
				</a>
			</dt>
			<dd class="min-w-0 text-right">
				{#if balance && origin}
					{#key month}
						<details>
							<!-- The margin keeps the area to tap large without moving the figure -->
							<summary
								class="-my-2.5 ml-auto flex min-h-11 w-fit cursor-pointer list-none items-center gap-1.5 [&::-webkit-details-marker]:hidden"
							>
								<svg
									viewBox="0 0 24 24"
									class="size-5 text-amber-700 dark:text-amber-400"
									fill="none"
									stroke="currentColor"
									stroke-width="2"
									stroke-linecap="round"
									stroke-linejoin="round"
									aria-hidden="true"
								>
									<path d="M12 4L2.5 20h19zM12 10v4M12 17v.01" />
								</svg>
								<span class="sr-only">
									{start.auditDate ? 'Changed by audit' : 'Differs from the previous month'}:
								</span>
								{formatCents(balance.cents)}
							</summary>
							<p class="pt-1 text-sm text-stone-600 dark:text-stone-400">{origin}</p>
						</details>
					{/key}
				{:else}
					{balance ? formatCents(balance.cents) : 'Not set'}
				{/if}
			</dd>
		</div>
		{#if !balance?.isEntered}
			<div class="text-right text-sm text-stone-600 dark:text-stone-400">
				<dt class="sr-only">Where it came from</dt>
				<dd>
					{balance ? "The previous month's running total" : 'Enter one to see the running total'}
				</dd>
			</div>
		{/if}
		{#if start.transferredCents !== 0}
			<div class="mt-1 flex flex-wrap justify-between gap-x-3">
				<dt>Transferred {start.transferredCents < 0 ? 'to' : 'from'} external accounts</dt>
				<dd class="ml-auto">{formatCents(start.transferredCents)}</dd>
			</div>
		{/if}
	</dl>
	{#if result?.message || result?.problem}
		<div class="mt-3"><Notice {result} /></div>
	{/if}
	{#if isOpen}
		{#key month}
			<div class="my-4 border-y border-stone-200 py-4 dark:border-stone-800">
				<MonthStartForm
					{month}
					{monthName}
					{path}
					initial={result?.values ?? savedStartValues(start.enteredCents)}
					errors={result?.errors}
					canRemove={start.enteredCents !== null}
					onSaved={returnHere}
				/>
			</div>
		{/key}
	{/if}
</div>
