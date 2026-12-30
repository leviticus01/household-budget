<script lang="ts">
	import { tick } from 'svelte';
	import type { HTMLInputAttributes } from 'svelte/elements';
	import { matchDescriptions } from '#lib/suggestions.ts';
	import { inputClass } from './styles.ts';

	// Not a <datalist>: Chrome on Android can draw its list without a background, over the form, and
	// a page can't style it.

	interface Props {
		/** From Field: what ties the input to its label and error. */
		attributes: HTMLInputAttributes;
		value: string;
		/** Descriptions used before, in the order to offer them. */
		descriptions: string[];
		/** Called after the text changes, whether typed or chosen. */
		onchanged: () => void;
	}

	let { attributes, value = $bindable(), descriptions, onchanged }: Props = $props();

	const listId = $props.id();
	let input: HTMLInputElement;
	let list = $state<HTMLUListElement>();
	let isOpen = $state(false);
	/** The one the arrow keys are on, or -1 while they are in the text. */
	let active = $state(-1);

	const matches = $derived(isOpen ? matchDescriptions(descriptions, value) : []);
	const isShown = $derived(matches.length > 0);

	function open() {
		isOpen = true;
		active = -1;
		if (list) list.scrollTop = 0;
	}

	function close() {
		isOpen = false;
		active = -1;
	}

	function choose(description: string) {
		value = description;
		close();
		onchanged();
		input.focus();
	}

	async function move(step: 1 | -1) {
		if (!isShown) open();
		if (matches.length === 0) return;
		// The text itself is one of the stops, between the last and the first
		const stops = matches.length + 1;
		active = ((active + 1 + step + stops) % stops) - 1;
		await tick();
		list?.children[active]?.scrollIntoView({ block: 'nearest' });
	}

	function onkeydown(event: KeyboardEvent) {
		// These keys belong to the keyboard while it is composing a character
		if (event.isComposing) return;
		if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
			event.preventDefault();
			void move(event.key === 'ArrowDown' ? 1 : -1);
		} else if (event.key === 'Enter' && active >= 0) {
			event.preventDefault();
			choose(matches[active]);
		} else if (event.key === 'Escape' && isShown) {
			event.preventDefault();
			close();
		}
	}
</script>

<div class="relative">
	<input
		{...attributes}
		bind:this={input}
		name="description"
		bind:value
		oninput={() => {
			open();
			onchanged();
		}}
		onclick={open}
		onblur={close}
		{onkeydown}
		required
		maxlength="200"
		autocomplete="off"
		role="combobox"
		aria-autocomplete="list"
		aria-expanded={isShown}
		aria-controls={isShown ? listId : undefined}
		aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
		class={inputClass}
	/>
	{#if isShown}
		<!-- Short enough to leave Save uncovered, and to cut the last row off, which shows that it
		     scrolls. Pressing it must not take the focus from the input, which would close it. -->
		<ul
			bind:this={list}
			id={listId}
			role="listbox"
			aria-label="Descriptions used before"
			onmousedown={(event) => event.preventDefault()}
			class="absolute inset-x-0 top-full z-5 mt-1 max-h-42 divide-y divide-stone-200 overflow-y-auto overscroll-contain rounded-lg border border-stone-400 bg-white shadow-lg dark:divide-stone-700 dark:border-stone-600 dark:bg-stone-800"
		>
			{#each matches as description, i (description)}
				<!-- The input handles the keys -->
				<!-- svelte-ignore a11y_click_events_have_key_events -->
				<li
					id="{listId}-{i}"
					role="option"
					aria-selected={i === active}
					onclick={() => choose(description)}
					class="flex min-h-11 cursor-pointer items-center px-3 py-2 wrap-anywhere hover:bg-stone-100 aria-selected:bg-stone-200 dark:hover:bg-stone-700 dark:aria-selected:bg-stone-600"
				>
					<span class="min-w-0">{description}</span>
				</li>
			{/each}
		</ul>
	{/if}
</div>
