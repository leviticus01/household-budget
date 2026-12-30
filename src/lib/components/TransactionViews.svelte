<script lang="ts">
	import { afterNavigate } from '$app/navigation';
	import { readSearchPlace, saveSearchPlace } from '#lib/tab-memory.ts';

	interface Props {
		view: 'recent' | 'todo' | 'search';
		/** How many things To-Do lists, shown on it. */
		toDoCount: number;
	}

	let { view, toDoCount }: Props = $props();

	const START = '/transactions?view=search';
	/** Search keeps its filters while the other views are open. */
	let searchPlace = $state(START);

	afterNavigate(({ to }) => {
		if (view === 'search' && to) saveSearchPlace(to.url);
		searchPlace = readSearchPlace() ?? START;
	});

	const views = $derived([
		{ id: 'recent', label: 'Recent', href: '/transactions' },
		{ id: 'todo', label: 'To-Do', href: '/transactions?view=todo' },
		{ id: 'search', label: 'Search', href: searchPlace }
	]);
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- the app is always at the root of its address -->
<nav
	aria-label="Transactions"
	class="grid grid-cols-3 gap-1 rounded-xl bg-stone-200 p-1 dark:bg-stone-800"
>
	{#each views as { id, label, href } (id)}
		<a
			{href}
			aria-current={view === id ? 'page' : undefined}
			class={[
				'flex min-h-11 items-center justify-center rounded-lg font-medium',
				view === id
					? 'bg-white shadow-sm dark:bg-stone-950'
					: 'text-stone-700 hover:bg-stone-100 dark:text-stone-300 dark:hover:bg-stone-700'
			]}
		>
			{label}
			{#if id === 'todo' && toDoCount > 0}
				<span
					class="ml-1.5 min-w-6 rounded-full bg-emerald-800 px-1.5 text-center text-sm text-white tabular-nums"
				>
					<span aria-hidden="true">{toDoCount}</span>
					<span class="sr-only">{toDoCount} open</span>
				</span>
			{/if}
		</a>
	{/each}
</nav>
