<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { tabOf, type Tab } from '#lib/tab-memory.ts';
	import { userGuideUrl } from '#lib/user-guide.ts';
	import type { Preferences } from '#lib/domain/preferences.ts';
	import QuickDisplay from './QuickDisplay.svelte';
	import type { Places } from './tab-places.svelte.ts';

	interface Props {
		places: Places;
		version: string;
		preferences: Preferences;
	}

	let { places, version, preferences }: Props = $props();

	const uid = $props.id();
	const DISPLAY = resolve('/(app)/menu/display');
	/** Stays as it is while pages change. */
	let isDisplayOpen = $state(false);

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
				{ name: 'Overview', path: '/overview' },
				{ name: 'Transactions', path: '/transactions' },
				{ name: 'Audits', path: resolve('/(app)/menu/audits') },
				{ name: 'Expected Transactions', path: resolve('/(app)/menu/expected') }
			]
		},
		{
			title: 'Manage',
			id: 'menu-manage',
			items: [
				{ name: 'Accounts & Categories', path: resolve('/(app)/menu/accounts-categories') },
				{ name: 'Plan Budget Amounts', path: resolve('/(app)/menu/budgets') }
			]
		},
		{
			title: 'Settings',
			id: 'menu-settings',
			items: [
				{ name: 'Display', path: DISPLAY },
				{ name: 'User', path: resolve('/(app)/menu/user') },
				{ name: 'Export database', path: resolve('/(app)/menu/export') }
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
					<li class="relative">
						<a
							href={hrefOf(path)}
							aria-current={currentOf(path)}
							class="flex min-h-9 items-center rounded-lg px-3 font-medium hover:bg-stone-100 aria-[current]:bg-emerald-50 aria-[current]:text-emerald-900 dark:hover:bg-stone-800 dark:aria-[current]:bg-emerald-950 dark:aria-[current]:text-emerald-300"
						>
							{name}
						</a>
						{#if path === DISPLAY}
							<!-- Beside the link, because a button can't be inside one -->
							<button
								type="button"
								aria-expanded={isDisplayOpen}
								aria-controls={isDisplayOpen ? `${uid}-display` : undefined}
								aria-label="Quick display choices"
								onclick={() => (isDisplayOpen = !isDisplayOpen)}
								class="absolute top-0 right-0 flex size-9 items-center justify-center rounded-lg hover:bg-stone-200 dark:hover:bg-stone-700"
							>
								<svg
									viewBox="0 0 24 24"
									class={['size-4 transition-transform', isDisplayOpen && 'rotate-180']}
									fill="none"
									stroke="currentColor"
									stroke-width="2"
									stroke-linecap="round"
									stroke-linejoin="round"
									aria-hidden="true"
								>
									<path d="M6 9l6 6l6-6" />
								</svg>
							</button>
							{#if isDisplayOpen}
								<div id="{uid}-display"><QuickDisplay {preferences} {places} /></div>
							{/if}
						{/if}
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
