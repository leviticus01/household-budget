<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { onMount, tick, untrack } from 'svelte';
	import { fromAction } from 'svelte/attachments';
	import {
		DRAFT_HOURS,
		forgetDraft,
		isEmptyAudit,
		readDraft,
		saveDraft
	} from '#lib/audit-draft.ts';
	import {
		comparisonSeen,
		needsDecision,
		readAudit,
		type AuditErrors,
		type AuditFormValues,
		type AuditSources
	} from '#lib/audit-form.ts';
	import { MANUAL_TYPES } from '#lib/domain/audit.ts';
	import { formatCents } from '#lib/domain/money.ts';
	import AuditSummary from './AuditSummary.svelte';
	import Field from './Field.svelte';
	import { FormSave } from './form-save.svelte.ts';
	import {
		alertClass,
		cardClass,
		inputClass,
		primaryButtonClass,
		secondaryButtonClass
	} from './styles.ts';

	type Candidate = AuditSources['candidates'][number] & {
		description: string;
		detail: string;
		isExpected: boolean;
	};

	interface Props {
		/** YYYY-MM */
		month: string;
		monthName: string;
		accounts: (AuditSources['accounts'][number] & { name: string; type: string })[];
		candidates: Candidate[];
		runningTotal: AuditSources['runningTotal'];
		/** Whether this person's own running total leaves Reimbursable out. */
		differsFromOverview: boolean;
		initial: AuditFormValues;
		errors?: AuditErrors;
		/** Why the last save was refused, when no single field is to blame. */
		problem?: string;
	}

	let {
		month,
		monthName,
		accounts,
		candidates,
		runningTotal,
		differsFromOverview,
		initial,
		errors,
		problem
	}: Props = $props();

	// The form keeps its own copy of the values, so a failed save or a refresh never undoes typing
	const start = untrack(() => initial);
	const startBalances = Object.entries(start.balances);
	const amounts = $state<Record<string, string>>(
		Object.fromEntries(startBalances.map(([id, { amount }]) => [id, amount]))
	);
	const reversed = $state<Record<string, boolean>>(
		Object.fromEntries(startBalances.map(([id, { isReversed }]) => [id, isReversed]))
	);
	let pending = $state(start.pending);
	let decision = $state(start.decision);

	let lastLine = 0;
	// `type` starts undefined to keep a choice made before Svelte starts; see TransactionForm
	const newLine = (amount = '', startType = 'checking_in') => ({
		id: ++lastLine,
		amount,
		startType,
		type: undefined as string | undefined
	});
	let manual = $state(start.manual.map(({ amount, type }) => newLine(amount, type)));

	const values = $derived<AuditFormValues>({
		balances: Object.fromEntries(
			accounts.map(({ id }) => [
				id,
				{ amount: amounts[id] ?? '', isReversed: reversed[id] ?? false }
			])
		),
		pending,
		manual: manual.map(({ amount, type, startType }) => ({ amount, type: type ?? startType })),
		decision
	});
	const figures = $derived(readAudit(values, { accounts, candidates, runningTotal }).figures);
	const seen = $derived(comparisonSeen(month, runningTotal, figures));

	// Picks up an audit left unfinished, unless something was entered here before scripts loaded or
	// a save just came back
	onMount(() => {
		const draft = isEmptyAudit(values) ? readDraft() : null;
		if (!draft) return;
		for (const [id, { amount, isReversed }] of Object.entries(draft.values.balances)) {
			amounts[id] = amount;
			reversed[id] = isReversed;
		}
		pending = draft.values.pending.filter((key) => candidates.some((c) => c.key === key));
		manual = draft.values.manual.map(({ amount, type }) => newLine(amount, type));
		// Accepting was for the figures shown then, which may have changed since
		decision = draft.seen === seen ? draft.values.decision : '';
	});
	// After `onMount`, so that it never replaces the draft with an empty form
	$effect(() => saveDraft(values, seen));

	const groups = $derived(
		[
			{
				groupId: 'checking',
				title: 'Checking',
				help: 'What the bank shows now.',
				reversedLabel: 'Overdrawn',
				accounts: accounts.filter((a) => !a.isCredit)
			},
			{
				groupId: 'credit',
				title: 'Credit cards',
				help: 'What you owe on each card now. Enter 0 for a card you owe nothing on.',
				reversedLabel: 'Overpaid',
				accounts: accounts.filter((a) => a.isCredit)
			}
		].filter((group) => group.accounts.length > 0)
	);
	const expected = $derived(candidates.filter((c) => c.isExpected));
	const others = $derived(candidates.filter((c) => !c.isExpected));
	const addedOthers = $derived(others.filter((c) => pending.includes(c.key)).length);

	const signed = (cents: number) => `${cents > 0 ? '+' : ''}${formatCents(cents)}`;

	let lines: HTMLElement;

	async function addLine() {
		manual.push(newLine());
		await tick();
		lines.querySelector<HTMLElement>('li:last-child input')?.focus();
	}

	const save = new FormSave(
		'This may not have been saved. Check your connection, then look for it in Audits.'
	);

	const submit: typeof save.submit = (input) => {
		const settle = save.submit(input);
		if (typeof settle !== 'function') return settle;
		return async (outcome) => {
			const { result } = outcome;
			// Before Audits opens, because it looks for an unfinished one. Being sent to sign in again is
			// a redirect too, and must not lose the audit.
			if (
				result.type === 'redirect' &&
				new URL(result.location, location.href).pathname === resolve('/(app)/menu/audits')
			) {
				forgetDraft();
			}
			await settle(outcome);
		};
	};
</script>

{#snippet choices(list: Candidate[])}
	<ul class="divide-y divide-stone-200 dark:divide-stone-800">
		{#each list as { key, description, detail, cents } (key)}
			<li>
				<label class="flex min-h-11 items-start gap-3 py-2">
					<input
						type="checkbox"
						name="pending"
						value={key}
						bind:group={pending}
						class="mt-0.5 size-5 shrink-0 accent-emerald-700"
					/>
					<span class="min-w-0 flex-1">
						<span class="block font-medium wrap-anywhere">{description}</span>
						<span class="block text-sm wrap-anywhere text-stone-600 dark:text-stone-400">
							{detail}
						</span>
					</span>
					<span class="shrink-0 font-medium tabular-nums">{signed(cents)}</span>
				</label>
			</li>
		{/each}
	</ul>
{/snippet}

<!-- On desktop the comparison stays in view beside the steps, which are wider than a phone's page -->
<div class="@container">
	<form
		method="POST"
		class="flex flex-col gap-6 @min-[46rem]:grid @min-[46rem]:grid-cols-[minmax(0,1fr)_21rem] @min-[46rem]:items-start"
		{@attach fromAction(enhance, () => submit)}
	>
		<input type="hidden" name="seen" value={seen} />

		<div class="flex min-w-0 flex-col gap-6">
			<div class="grid items-start gap-6 *:only:col-span-full @min-[64rem]:grid-cols-2">
				{#each groups as { groupId, title, help, reversedLabel, accounts: listed } (title)}
					<section aria-labelledby={groupId} class="{cardClass} p-4">
						<h2 id={groupId} class="text-lg font-medium">{title}</h2>
						<p class="text-sm text-stone-600 dark:text-stone-400">{help}</p>
						<div class="mt-4 flex flex-col gap-4">
							{#each listed as { id, name, type } (id)}
								<div class="flex items-start gap-3">
									<input type="hidden" name="account" value={id} />
									<div class="min-w-0 flex-1">
										<Field
											label={type === 'savings' ? `${name} (savings)` : name}
											error={errors?.balances?.[id]}
										>
											{#snippet control(attributes)}
												<input
													{...attributes}
													name="balance-{id}"
													bind:value={amounts[id]}
													required
													inputmode="decimal"
													autocomplete="off"
													placeholder="0.00"
													class={inputClass}
												/>
											{/snippet}
										</Field>
									</div>
									<label class="mt-6 flex min-h-11 shrink-0 items-center gap-2 text-sm">
										<input
											type="checkbox"
											name="reversed-{id}"
											bind:checked={reversed[id]}
											class="size-5 accent-emerald-700"
										/>
										{reversedLabel}<span class="sr-only">: {name}</span>
									</label>
								</div>
							{/each}
						</div>
					</section>
				{/each}
			</div>

			<section aria-labelledby="pending" class="{cardClass} p-4">
				<h2 id="pending" class="text-lg font-medium">Pending</h2>
				<p class="text-sm text-stone-600 dark:text-stone-400">
					Add what isn't in the balances above yet. If a card payment has left checking but hasn't
					reached the card, add only the card's side.
				</p>
				{#if expected.length > 0}
					<div class="mt-2">{@render choices(expected)}</div>
				{:else}
					<p class="mt-3">Nothing is marked pending or dated after today.</p>
				{/if}
				{#if others.length > 0}
					<details class="mt-2 border-t border-stone-200 dark:border-stone-800">
						<summary
							class="flex min-h-11 cursor-pointer items-center gap-2 font-medium text-emerald-800 dark:text-emerald-400"
						>
							Other transactions since last month{addedOthers > 0 ? ` (${addedOthers} added)` : ''}
							<svg
								viewBox="0 0 24 24"
								class="size-4 shrink-0 in-open:rotate-180"
								fill="none"
								stroke="currentColor"
								stroke-width="2"
								stroke-linecap="round"
								stroke-linejoin="round"
								aria-hidden="true"
							>
								<path d="M6 9l6 6l6-6" />
							</svg>
						</summary>
						<div class="max-h-96 overflow-y-auto">{@render choices(others)}</div>
					</details>
				{/if}

				<div
					bind:this={lines}
					class="mt-2 flex flex-col gap-3 border-t border-stone-200 pt-4 dark:border-stone-800"
				>
					{#if manual.length > 0}
						<ul class="flex flex-col gap-4">
							{#each manual as line, index (line.id)}
								<li class="flex flex-wrap items-start gap-3">
									<div class="min-w-0 flex-1">
										<Field label="Pending amount" error={errors?.manual?.[index]}>
											{#snippet control(attributes)}
												<input
													{...attributes}
													name="manualAmount"
													bind:value={line.amount}
													inputmode="decimal"
													autocomplete="off"
													placeholder="0.00"
													class={inputClass}
												/>
											{/snippet}
										</Field>
									</div>
									<button
										type="button"
										onclick={() => manual.splice(index, 1)}
										class="{secondaryButtonClass} mt-6"
									>
										Remove<span class="sr-only"> pending amount {index + 1}</span>
									</button>
									<div class="min-w-0 basis-full">
										<Field label="What it is">
											{#snippet control(attributes)}
												<select
													{...attributes}
													name="manualType"
													bind:value={line.type}
													defaultValue={line.startType}
													class={inputClass}
												>
													{#each Object.entries(MANUAL_TYPES) as [type, { label, sign }] (type)}
														<option value={type}>
															{label} ({sign > 0 ? 'adds' : 'subtracts'})
														</option>
													{/each}
												</select>
											{/snippet}
										</Field>
									</div>
								</li>
							{/each}
						</ul>
					{/if}
					<button type="button" onclick={addLine} class="{secondaryButtonClass} self-start">
						Add an amount
					</button>
				</div>
			</section>
		</div>

		<section
			aria-labelledby="comparison"
			class="{cardClass} flex flex-col gap-4 p-4 @min-[46rem]:sticky @min-[46rem]:top-[calc(4.25rem+env(safe-area-inset-top))] @min-[46rem]:max-h-[calc(100dvh-5.25rem)] @min-[46rem]:overflow-y-auto"
		>
			<h2 id="comparison" class="text-lg font-medium">Comparison</h2>
			{#if figures}
				<AuditSummary {figures} {monthName} />
			{:else}
				<p>Enter every balance to compare them with the running total.</p>
			{/if}
			{#if differsFromOverview}
				<p class="text-sm text-stone-600 dark:text-stone-400">
					This running total counts Reimbursable, because your real accounts do. Yours in Overview
					leaves it out.
				</p>
			{/if}

			{#if figures && needsDecision(figures)}
				<fieldset
					class="flex min-w-0 flex-col gap-1"
					aria-describedby={errors?.decision ? 'decision-error' : undefined}
				>
					<legend class="font-medium">Update {monthName}'s starting balance?</legend>
					<p class="text-sm text-stone-600 dark:text-stone-400">
						If a transaction is missing or wrong, decline and correct that instead.
					</p>
					<label class="flex min-h-11 items-center gap-3">
						<input
							type="radio"
							name="decision"
							value="accept"
							bind:group={decision}
							required
							class="size-5 shrink-0 accent-emerald-700"
						/>
						{runningTotal.startCents === null
							? `Accept: set it to ${formatCents(figures.suggestedStartCents)}`
							: `Accept: change it from ${formatCents(runningTotal.startCents)} to ${formatCents(figures.suggestedStartCents)}`}
					</label>
					<label class="flex min-h-11 items-center gap-3">
						<input
							type="radio"
							name="decision"
							value="decline"
							bind:group={decision}
							class="size-5 shrink-0 accent-emerald-700"
						/>
						Decline: leave it as it is
					</label>
					{#if errors?.decision}
						<p id="decision-error" class="text-sm text-red-800 dark:text-red-300">
							{errors.decision}
						</p>
					{/if}
				</fieldset>
			{/if}

			{#if save.problem || problem}
				<p role="alert" class={alertClass}>{save.problem || problem}</p>
			{/if}
			<div class="flex gap-3">
				<button disabled={save.submitting} class="{primaryButtonClass} flex-1">
					{save.submitting ? 'Saving…' : 'Save audit'}
				</button>
				<a href={resolve('/(app)/menu/audits')} onclick={forgetDraft} class={secondaryButtonClass}>
					Discard
				</a>
			</div>
			<p class="text-sm text-stone-600 dark:text-stone-400">
				Nothing changes until you save. If you leave this page, the audit is kept until you close
				the app, or for {DRAFT_HOURS} hours.
			</p>
		</section>
	</form>
</div>
