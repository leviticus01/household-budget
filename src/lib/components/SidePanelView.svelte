<script lang="ts">
	import type { Attachment } from 'svelte/attachments';
	import type { TransactionFormValues } from '#lib/transaction-form.ts';
	import ConfirmAction from './ConfirmAction.svelte';
	import ExpectedPanelForm from './ExpectedPanelForm.svelte';
	import type { InPlace } from './form-save.svelte.ts';
	import MatchOffer from './MatchOffer.svelte';
	import RepaidOffer from './RepaidOffer.svelte';
	import {
		useSidePanel,
		type PanelQuestion,
		type TransactionPanelForm
	} from './side-panel.svelte.ts';
	import { alertClass, cardClass, secondaryButtonClass } from './styles.ts';
	import TransactionForm from './TransactionForm.svelte';
	import { useWideWindow } from './wide-window.svelte.ts';

	const panel = useSidePanel();
	const wide = useWideWindow();
	const uid = $props.id();

	type Errors = Record<string, string> | undefined;
	let errors = $state.raw<Errors>();
	let problem = $state('');
	$effect(() => {
		// A form that starts again has nothing wrong with it yet
		void panel.formKey;
		errors = undefined;
		problem = '';
	});

	const title = $derived.by(() => {
		const { form } = panel;
		if (!form) return 'One more question';
		if (form.kind !== 'expected') return `${form.kind === 'add' ? 'Add' : 'Edit'} transaction`;
		return `${form.id === null ? 'Add' : 'Edit'} expected transaction`;
	});

	function refused(data: Record<string, unknown>) {
		errors = data.errors as Errors;
		problem = (data.problem as string | undefined) ?? '';
	}

	const handle = (form: TransactionPanelForm): InPlace => ({
		refused,
		async saved(data, submitter) {
			if (form.kind === 'edit') return panel.saved(String(data.message), form.id);
			const { added, next, suggestions } = data as {
				added: { id: number; message: string } & PanelQuestion;
				next: TransactionFormValues;
				suggestions: TransactionPanelForm['suggestions'];
			};
			const asks = added.match !== null || added.repaid.length > 0;
			await panel.saved(added.message, added.id, {
				form:
					submitter === 'another'
						? { ...form, action: '/transactions/new', initial: next, suggestions }
						: null,
				question: asks ? { match: added.match, repaid: added.repaid } : null
			});
		}
	});

	const removal: InPlace = {
		refused,
		saved: (data) => panel.saved(String(data.message), null)
	};

	const answer = {
		refused,
		saved: (data: Record<string, unknown>) => panel.answered(String(data.message ?? data.done)),
		decline() {
			panel.question = null;
			if (!panel.form) panel.close();
		}
	};

	/** Typing can start at once, on opening and after each save. */
	const focusFirst: Attachment<HTMLElement> = (element) => {
		element
			.querySelector<HTMLElement>('input:not([type="hidden"]), button')
			?.focus({ preventScroll: true });
	};

	function onkeydown(event: KeyboardEvent) {
		// A menu or an open list takes it first, and a dialog closes by itself
		if (event.key !== 'Escape' || event.defaultPrevented || !panel.isOpen) return;
		if (document.querySelector('dialog[open]')) return;
		// Otherwise the same key press would close the question that this may open
		event.preventDefault();
		panel.close();
	}

	let dialog = $state<HTMLDialogElement>();
	$effect(() => {
		if (panel.afterDropping) dialog?.showModal();
		else dialog?.close();
	});
</script>

<svelte:window
	{onkeydown}
	onbeforeunload={(event: BeforeUnloadEvent) => {
		if (panel.isDirty) event.preventDefault();
	}}
/>

{#if panel.isOpen}
	<!-- It covers part of the page until there is room beside it, and all of it if the window is made
	     as narrow as a phone, so that what was typed stays -->
	<aside
		aria-labelledby="{uid}-title"
		class="fixed inset-0 z-20 overflow-y-auto border-stone-200 bg-white px-4 pt-4 lg:top-[calc(3.25rem+1px+env(safe-area-inset-top))] lg:left-auto lg:z-9 lg:w-96 lg:border-l lg:shadow-xl xl:sticky xl:bottom-auto xl:h-[calc(100dvh-3.25rem-1px-env(safe-area-inset-top))] xl:shrink-0 xl:shadow-none dark:border-stone-800 dark:bg-stone-900"
	>
		<div class="mb-3 flex items-center justify-between gap-3">
			<h2 id="{uid}-title" class="text-lg font-medium">{title}</h2>
			{#if panel.form?.kind === 'edit'}
				<div class="ml-auto">
					<ConfirmAction
						action="/transactions?/delete"
						id={panel.form.id}
						verb="Delete"
						question="Delete this transaction?"
						explanation="{panel.form.about}. This can't be undone."
						isDestructive
						inPlace={removal}
					/>
				</div>
			{:else if panel.form?.kind === 'expected' && panel.form.id !== null}
				<div class="ml-auto">
					<ConfirmAction
						action="/menu/expected?/delete"
						id={panel.form.id}
						verb="Delete"
						question="Delete {panel.form.initial.description}?"
						explanation="It will no longer be expected. Transactions already entered stay."
						isDestructive
						inPlace={removal}
					/>
				</div>
			{/if}
			<button
				type="button"
				onclick={() => panel.close()}
				aria-label="Close"
				class="-mr-2 flex size-9 items-center justify-center rounded-lg hover:bg-stone-100 dark:hover:bg-stone-800"
			>
				<svg
					viewBox="0 0 24 24"
					class="size-5"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					stroke-linecap="round"
					aria-hidden="true"
				>
					<path d="M6 6l12 12M18 6L6 18" />
				</svg>
			</button>
		</div>
		{#if problem}<p role="alert" class="{alertClass} mb-4 wrap-anywhere">{problem}</p>{/if}

		{#if panel.question}
			{const { match, repaid } = $derived(panel.question)}
			<div class="mb-4" {@attach panel.form ? undefined : focusFirst}>
				{#if match}
					<MatchOffer {match} panel={answer} />
				{:else}
					<RepaidOffer expenses={repaid} panel={answer} />
				{/if}
			</div>
		{/if}

		{#if panel.form}
			{#key panel.formKey}
				{const form = panel.form}
				<div {@attach focusFirst}>
					{#if form.kind === 'expected'}
						<ExpectedPanelForm {form} {errors} {refused} />
					{:else}
						<TransactionForm
							action={form.kind === 'add' ? form.action : '/transactions?/update'}
							transactionId={form.kind === 'edit' ? form.id : undefined}
							initial={form.initial}
							{errors}
							accounts={form.accounts}
							categories={form.categories}
							suggestions={form.suggestions}
							inPlace={handle(form)}
							bind:isDirty={panel.isDirty}
						>
							{#snippet buttons()}
								{#if form.kind === 'add'}
									<button
										name="then"
										value="another"
										class="{secondaryButtonClass} px-3! whitespace-nowrap"
									>
										Save and add another
									</button>
								{:else}
									<button
										type="button"
										onclick={() => panel.close()}
										class="{secondaryButtonClass} flex-1"
									>
										Cancel
									</button>
								{/if}
							{/snippet}
						</TransactionForm>
					{/if}
				</div>
			{/key}
		{/if}
	</aside>

	<dialog
		bind:this={dialog}
		aria-labelledby="{uid}-drop"
		onclose={() => (panel.afterDropping = null)}
		class="{cardClass} m-auto w-[calc(100%-2rem)] max-w-sm p-4 text-inherit backdrop:bg-black/50"
	>
		<h2 id="{uid}-drop" class="text-lg font-medium">Drop your changes?</h2>
		<p class="mt-1 text-stone-600 dark:text-stone-400">What you entered hasn't been saved.</p>
		<div class="mt-4 flex gap-3">
			<button
				type="button"
				onclick={() => (panel.afterDropping = null)}
				class="{secondaryButtonClass} flex-1"
			>
				Keep editing
			</button>
			<button
				type="button"
				onclick={() => panel.drop()}
				class="min-h-11 flex-1 rounded-lg bg-red-800 px-4 font-medium text-white hover:bg-red-900"
			>
				Drop changes
			</button>
		</div>
	</dialog>
{/if}

<!-- On desktop it is always there, because screen readers announce only changes inside one they
     already know. Phones never open the panel. -->
{#if wide.isWide || panel.message}
	<div
		role="status"
		class="pointer-events-none fixed inset-x-0 bottom-20 z-20 flex justify-center px-4 lg:bottom-14"
	>
		{#if panel.message}
			<p
				class="max-w-xl rounded-xl bg-stone-900 px-4 py-3 wrap-anywhere text-white shadow-lg dark:bg-stone-100 dark:text-stone-900"
			>
				{panel.message}
			</p>
		{/if}
	</div>
{/if}
