<script lang="ts">
	import { enhance, type SubmitFunction } from '$app/forms';
	import { refreshAll } from '$app/navigation';
	import { page } from '$app/state';
	import { onMount } from 'svelte';
	import { fromAction } from 'svelte/attachments';
	import { useBanner } from './banner.svelte.ts';
	import { useSidePanel } from './side-panel.svelte.ts';
	import { useWideWindow } from './wide-window.svelte.ts';

	const banner = useBanner();
	const panel = useSidePanel();
	const wide = useWideWindow();

	/** Where the phone's form needs the space at the bottom, for its own Save button. */
	const isOnTop = $derived(page.route.id === '/(app)/transactions/new');

	/** Without scripts, undoing returns to the same list, but not to a form or question in it. */
	const action = $derived.by(() => {
		if (page.url.pathname !== '/transactions') return '/transactions?/undo';
		const kept = [...page.url.searchParams].filter(
			([name]) => !name.startsWith('/') && !['edit', 'match', 'repaid'].includes(name)
		);
		const list = new URLSearchParams(kept).toString();
		return `/transactions?${list && `${list}&`}/undo`;
	});

	let box = $state<HTMLElement>();
	onMount(() => {
		// A phone goes on "hovering" over whatever was tapped last
		const canHover = matchMedia('(hover: hover)');
		banner.isHeld = () =>
			!!box && (box.matches(':focus-within') || (canHover.matches && box.matches(':hover')));
	});

	let submitting = false;
	type Fields = Record<string, unknown> | undefined;
	// Handled here and not by the page, which may be another one than the action's
	const submit: SubmitFunction<Fields, Fields> = ({ cancel }) => {
		if (submitting) return cancel();
		submitting = true;
		return async ({ result }) => {
			submitting = false;
			if (result.type === 'redirect') location.assign(result.location);
			else if (result.type === 'error') {
				banner.fail('Not undone. Check your connection, then try again.', true);
			} else if (result.type === 'failure') {
				banner.fail(String(result.data?.problem), false);
				await refreshAll();
			} else {
				banner.show({ done: String(result.data?.done) });
				await panel.undone((result.data?.undoneId as number | null | undefined) ?? null);
				await refreshAll();
			}
		};
	};
</script>

<!-- On desktop the message's element is always there, because screen readers announce only changes
     inside one they already know -->
{#if wide.isWide || banner.current}
	<div
		class={[
			'pointer-events-none fixed inset-x-0 z-20 flex justify-center px-4 lg:top-auto lg:bottom-14 lg:left-60',
			isOnTop
				? 'top-[calc(3.5rem+env(safe-area-inset-top))]'
				: 'bottom-[calc(5rem+env(safe-area-inset-bottom))]',
			panel.isOpen && 'lg:right-96'
		]}
	>
		<div
			bind:this={box}
			class={banner.current
				? 'pointer-events-auto flex max-w-xl min-w-0 flex-1 items-center gap-3 rounded-xl bg-stone-900 py-1 pr-1 pl-4 text-white shadow-lg lg:flex-initial dark:bg-stone-100 dark:text-stone-900'
				: 'sr-only'}
		>
			<p role="status" class="min-w-0 flex-1 py-2 pr-3 wrap-anywhere">
				{banner.problem || banner.current?.done}
			</p>
			{#if banner.current?.undo}
				<form method="POST" {action} {@attach fromAction(enhance, () => submit)}>
					<input type="hidden" name="undo" value={banner.current.undo} />
					<button class="min-h-11 rounded-lg px-3 font-semibold underline">Undo</button>
				</form>
			{/if}
		</div>
	</div>
{/if}
