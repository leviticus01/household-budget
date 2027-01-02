<script lang="ts">
	import { enhance } from '$app/forms';
	import { refreshAll } from '$app/navigation';
	import { untrack } from 'svelte';
	import { fromAction } from 'svelte/attachments';
	import { formatDay } from '#lib/domain/dates.ts';
	import ExpectedForm from './ExpectedForm.svelte';
	import { submitInPlace, type InPlace } from './form-save.svelte.ts';
	import { useSidePanel, type PanelForm } from './side-panel.svelte.ts';
	import { compactButtonClass } from './styles.ts';

	interface Props {
		form: Extract<PanelForm, { kind: 'expected' }>;
		errors?: Record<string, string>;
		refused: InPlace['refused'];
	}

	let { form, errors, refused }: Props = $props();

	const panel = useSidePanel();
	const inPlace: InPlace = {
		refused: (data) => refused(data),
		saved: (data) => panel.saved({ done: String(data.message) }, null)
	};
	const putBack: InPlace = {
		refused: async (data) => {
			await refused(data);
			await refreshAll();
		},
		// Closes it too, because the next date in the form may no longer be the next one
		saved: (data) => panel.saved({ done: String(data.message) }, null)
	};
	const discarded = untrack(() => form.discarded);
</script>

<ExpectedForm
	action="/menu/expected?/{form.id === null ? 'create' : 'update'}"
	expectedId={form.id ?? undefined}
	initial={form.initial}
	{errors}
	accounts={form.accounts}
	categories={form.categories}
	{inPlace}
	oncancel={() => panel.close()}
	bind:isDirty={panel.isDirty}
/>

{#if discarded.length > 0}
	<div class="pb-4">
		<h3 class="text-sm font-medium">Discarded lately</h3>
		{#if panel.isDirty}
			<p class="text-sm text-stone-600 dark:text-stone-400">
				Save or drop your changes to put one back.
			</p>
		{/if}
		<ul>
			{#each discarded as date (date)}
				<li class="flex items-center justify-between gap-3 py-1 text-sm">
					{formatDay(date)}
					<form
						method="POST"
						action="/menu/expected?/restore"
						{@attach fromAction(enhance, () => submitInPlace(putBack))}
					>
						<input type="hidden" name="id" value={form.id} />
						<input type="hidden" name="date" value={date} />
						<button
							disabled={panel.isDirty}
							aria-label="Put back {formatDay(date)}"
							class="{compactButtonClass} disabled:opacity-60"
						>
							Put back
						</button>
					</form>
				</li>
			{/each}
		</ul>
	</div>
{/if}
