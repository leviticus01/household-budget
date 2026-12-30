<script lang="ts" generics="T">
	import { enhance, type SubmitFunction } from '$app/forms';
	import { refreshAll } from '$app/navigation';
	import { flushSync, onDestroy, untrack, type Snippet } from 'svelte';
	import { fromAction } from 'svelte/attachments';
	import { alertClass } from './styles.ts';

	interface Props {
		items: T[];
		/** Identifies an item, both on the page and in the saved order. */
		keyOf: (item: T) => string | number;
		nameOf: (item: T) => string;
		/** Where to post the new order, as keys separated by spaces. */
		action: string;
		/** Draws one item, with its handle somewhere inside. */
		children: Snippet<[item: T, handle: Snippet]>;
		listClass?: string;
		itemClass?: string;
	}

	let { items, keyOf, nameOf, action, children, listClass, itemClass }: Props = $props();

	// The list keeps its own order, so a save finishing never disturbs the next drag
	let order = $state.raw(untrack(() => items));
	let announcement = $state('');

	let list: HTMLUListElement;
	let form: HTMLFormElement;

	// While dragging, rows only slide with transforms. Moving the elements themselves would end the
	// touch. `tops` and `heights` are from the start of the drag, measured from the top of the list.
	interface Drag {
		from: number;
		to: number;
		/** How far the row has moved from its place. */
		shift: number;
		tops: number[];
		heights: number[];
		/** The space between one row and the next. */
		gap: number;
		/** Where in the row it was picked up. */
		grab: number;
		pointerY: number;
	}
	let drag = $state.raw<Drag | null>(null);
	let frame = 0;

	// Closer than this to the header or bottom bar, the page scrolls
	const TOP_EDGE = 150;
	const BOTTOM_EDGE = 110;
	const SCROLL_STEP = 8;

	function start(event: PointerEvent, from: number) {
		if (drag || event.button !== 0) return;
		(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
		const listTop = list.getBoundingClientRect().top;
		const rects = [...list.children].map((row) => row.getBoundingClientRect());
		const tops = rects.map((r) => r.top - listTop);
		const heights = rects.map((r) => r.height);
		drag = {
			from,
			to: from,
			shift: 0,
			tops,
			heights,
			gap: rects.length > 1 ? tops[1] - tops[0] - heights[0] : 0,
			grab: event.clientY - rects[from].top,
			pointerY: event.clientY
		};
		frame = requestAnimationFrame(scrollNearEdges);
	}

	function follow(pointerY: number) {
		if (!drag) return;
		const { from, tops, heights, grab } = drag;
		const last = tops.length - 1;
		const lowest = tops[last] + heights[last] - heights[from];
		const wanted = pointerY - list.getBoundingClientRect().top - grab;
		const top = Math.min(Math.max(wanted, 0), lowest);
		const middle = (i: number) => tops[i] + heights[i] / 2;

		// It takes a row's place once it covers half of that row
		let to = from;
		while (to > 0 && top < middle(to - 1)) to--;
		while (to < last && top + heights[from] > middle(to + 1)) to++;
		drag = { ...drag, to, pointerY, shift: top - tops[from] };
	}

	function scrollNearEdges() {
		if (!drag) return;
		const { pointerY } = drag;
		const step =
			pointerY < TOP_EDGE
				? -SCROLL_STEP
				: pointerY > window.innerHeight - BOTTOM_EDGE
					? SCROLL_STEP
					: 0;
		if (step !== 0) {
			window.scrollBy({ top: step, behavior: 'instant' });
			follow(pointerY);
		}
		frame = requestAnimationFrame(scrollNearEdges);
	}

	function drop() {
		if (!drag) return;
		const { from, to } = drag;
		cancel();
		move(from, to);
	}

	function cancel() {
		cancelAnimationFrame(frame);
		drag = null;
	}

	onDestroy(() => {
		if (frame) cancelAnimationFrame(frame);
	});

	function move(from: number, to: number) {
		if (from === to || to < 0 || to >= order.length) return;
		const next = [...order];
		const [moved] = next.splice(from, 1);
		next.splice(to, 0, moved);
		order = next;
		announcement = `${nameOf(moved)}, ${to + 1} of ${next.length}`;
		// The form has to hold the new order before it is sent
		flushSync();
		form.requestSubmit();
	}

	function useKeys(event: KeyboardEvent, from: number) {
		const step = { ArrowUp: -1, ArrowDown: 1 }[event.key];
		if (!step) return;
		event.preventDefault();
		if (drag) return;
		const handle = event.currentTarget as HTMLElement;
		move(from, from + step);
		handle.focus();
	}

	/** How far a row slides to make room for the one being dragged. */
	function slide(i: number): number {
		if (!drag) return 0;
		const { from, to, shift, heights, gap } = drag;
		if (i === from) return shift;
		if (i > from && i <= to) return 0 - heights[from] - gap;
		if (i < from && i >= to) return heights[from] + gap;
		return 0;
	}

	let submitting = false;
	let changedAgain = false;
	let problem = $state('');

	type Fields = Record<string, unknown> | undefined;

	const submit: SubmitFunction<Fields, Fields> = ({ cancel: cancelSubmit }) => {
		// Each save sends the whole order, so only the latest one matters
		if (submitting) {
			changedAgain = true;
			return cancelSubmit();
		}
		submitting = true;
		return async ({ result, update }) => {
			submitting = false;
			if (result.type === 'redirect') return update();
			problem = {
				success: '',
				failure: 'This order could not be saved. Reload the page and try again.',
				error: 'This order may not have been saved. Check your connection, then move it again.'
			}[result.type];
			if (changedAgain) {
				changedAgain = false;
				form?.requestSubmit();
			} else if (result.type === 'success') {
				// Pages loaded early, by pointing at a link such as Done, still have the old order
				await refreshAll();
			}
		};
	};
</script>

{#snippet handle(item: T, i: number)}
	<!-- Only the handle drags, so swiping anywhere else still scrolls the page -->
	<button
		type="button"
		aria-label="Move {nameOf(item)}"
		onpointerdown={(event) => start(event, i)}
		onpointermove={(event) => follow(event.clientY)}
		onpointerup={drop}
		onpointercancel={cancel}
		onkeydown={(event) => useKeys(event, i)}
		class="flex size-11 shrink-0 cursor-grab touch-none items-center justify-center rounded-lg text-stone-600 select-none hover:bg-stone-100 active:cursor-grabbing dark:text-stone-400 dark:hover:bg-stone-800"
	>
		<svg
			viewBox="0 0 24 24"
			class="size-6"
			fill="none"
			stroke="currentColor"
			stroke-width="2"
			stroke-linecap="round"
			aria-hidden="true"
		>
			<path d="M5 8h14M5 12h14M5 16h14" />
		</svg>
	</button>
{/snippet}

<form bind:this={form} method="POST" {action} hidden {@attach fromAction(enhance, () => submit)}>
	<input type="hidden" name="order" value={order.map(keyOf).join(' ')} />
</form>
{#if problem}
	<p role="alert" class="{alertClass} m-4">{problem}</p>
{/if}
<p aria-live="polite" class="sr-only">{announcement}</p>
<ul bind:this={list} class={listClass}>
	{#each order as item, i (keyOf(item))}
		<li
			style:transform={drag ? `translateY(${slide(i)}px)` : undefined}
			class={[
				itemClass,
				drag?.from === i && 'relative z-1 shadow-lg ring-1 ring-stone-300 dark:ring-stone-600',
				drag && drag.from !== i && 'transition-transform motion-reduce:transition-none'
			]}
		>
			{#snippet ownHandle()}{@render handle(item, i)}{/snippet}
			{@render children(item, ownHandle)}
		</li>
	{/each}
</ul>
