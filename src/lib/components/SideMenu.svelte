<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { tabOf, type Tab } from '#lib/tab-memory.ts';
	import { userGuideUrl } from '#lib/user-guide.ts';
	import type { Places } from './tab-places.svelte.ts';

	let { places, version }: { places: Places; version: string } = $props();

	interface Item {
		name: string;
		path: string;
	}

	/** Reopens where it was left, or starts again when it is already open. */
	const tabHref = (tab: Tab) => (tabOf(page.url.pathname) === tab ? tab : places.of(tab));

	const sections: { title: string; id: string; items: Item[] }[] = [
		{
			title: 'Budget',
			id: 'menu-budget',
			items: [
				{ name: 'Month', path: '/month' },
				{ name: 'Year', path: '/year' },
				{ name: 'Transactions', path: '/transactions' },
				{ name: 'Audits', path: resolve('/(app)/menu/audits') },
				{ name: 'Expected Transactions', path: resolve('/(app)/menu/expected') }
			]
		},
		{
			title: 'Manage',
			id: 'menu-manage',
			items: [
				{ name: 'Accounts', path: resolve('/(app)/menu/accounts') },
				{ name: 'Categories', path: resolve('/(app)/menu/categories') },
				{ name: 'Plan Budget Amounts', path: resolve('/(app)/menu/budgets') }
			]
		},
		{
			title: 'Settings',
			id: 'menu-settings',
			items: [
				{ name: 'Display', path: resolve('/(app)/menu/display') },
				{ name: 'User', path: resolve('/(app)/menu/user') }
			]
		}
	];

	function hrefOf(path: string): string {
		const tab = tabOf(path);
		return tab && tab !== '/menu' ? tabHref(tab) : path;
	}

	/** Marks the item on the pages below it too, though those aren't the page it links to. */
	function currentOf(path: string): 'page' | 'true' | undefined {
		if (page.url.pathname === path) return 'page';
		return page.url.pathname.startsWith(`${path}/`) ? 'true' : undefined;
	}

	const footerLink =
		'inline-flex min-h-8 items-center font-medium text-emerald-800 hover:underline dark:text-emerald-400';
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- resolved above, or the start of a tab -->
<!-- Only from 1024 px. BottomNav replaces it on anything narrower. -->
<nav
	aria-label="Main"
	class="sticky top-[calc(3.25rem+env(safe-area-inset-top))] hidden h-[calc(100dvh-3.25rem-env(safe-area-inset-top))] w-60 shrink-0 flex-col gap-5 overflow-y-auto border-r border-stone-200 bg-white px-3 pt-5 pb-3 text-sm lg:flex dark:border-stone-800 dark:bg-stone-900"
>
	{#each sections as { title, id, items } (id)}
		<div>
			<p
				{id}
				class="mb-1 px-3 text-xs font-semibold tracking-wide text-stone-600 uppercase dark:text-stone-400"
			>
				{title}
			</p>
			<ul aria-labelledby={id} class="flex flex-col gap-0.5">
				{#each items as { name, path } (path)}
					<li>
						<a
							href={hrefOf(path)}
							aria-current={currentOf(path)}
							class="flex min-h-9 items-center rounded-lg px-3 font-medium hover:bg-stone-100 aria-[current]:bg-emerald-50 aria-[current]:text-emerald-900 dark:hover:bg-stone-800 dark:aria-[current]:bg-emerald-950 dark:aria-[current]:text-emerald-300"
						>
							{name}
						</a>
					</li>
				{/each}
			</ul>
		</div>
	{/each}
	<div
		class="mt-auto flex flex-wrap items-center gap-x-3 px-3 text-xs text-stone-600 dark:text-stone-400"
	>
		<span>v{version}</span>
		<a
			href={userGuideUrl(version)}
			target="_blank"
			rel="noopener noreferrer"
			class={footerLink}
			title="Opens GitHub"
		>
			Guide
		</a>
		<a
			href={resolve('/(app)/menu/whats-new')}
			aria-current={currentOf('/menu/whats-new')}
			class={footerLink}
		>
			What's new
		</a>
	</div>
</nav>
