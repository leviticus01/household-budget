<script lang="ts">
	import { resolve } from '$app/paths';
	import { cardClass } from '#lib/components/styles.ts';
	import { pageTitle } from '#lib/page-title.ts';
	import { userGuideUrl } from '#lib/user-guide.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	interface Link {
		name: string;
		about: string;
		href: string;
		/** Leaves the app, so it opens in a new window. */
		isOutside?: boolean;
	}

	// The same groups as SideMenu, without the pages that the bottom bar opens
	const BUDGET: Link[] = [
		{
			name: 'Audits',
			about: 'Check the running total against your real accounts',
			href: resolve('/(app)/menu/audits')
		},
		{
			name: 'Expected Transactions',
			about: 'Bills, paychecks and others that repeat',
			href: resolve('/(app)/menu/expected')
		}
	];
	const MANAGE: Link[] = [
		{
			name: 'Accounts',
			about: 'Add, rename, archive or delete',
			href: resolve('/(app)/menu/accounts')
		},
		{
			name: 'Categories',
			about: 'Add, rename, archive or delete',
			href: resolve('/(app)/menu/categories')
		},
		{
			name: 'Plan Budget Amounts',
			about: 'What to plan for each year and month',
			href: resolve('/(app)/menu/budgets')
		}
	];
	const SETTINGS: Link[] = [
		{
			name: 'Display',
			about: 'Theme, home screen, what to show and cards, only for you',
			href: resolve('/(app)/menu/display')
		},
		{
			name: 'User',
			about: 'Change your password',
			href: resolve('/(app)/menu/user')
		},
		{
			name: 'Export database',
			about: 'Download a copy of the whole budget',
			href: resolve('/(app)/menu/export')
		}
	];
	const about: Link[] = $derived([
		{
			name: "What's new",
			about: 'What changed in each version',
			href: resolve('/(app)/menu/whats-new')
		},
		{
			name: 'User guide',
			about: 'How to use the app. Opens GitHub',
			href: userGuideUrl(data.version),
			isOutside: true
		}
	]);
</script>

<svelte:head>
	<title>{pageTitle('Menu')}</title>
</svelte:head>

{#snippet group(title: string, id: string, links: Link[])}
	<section aria-labelledby={id}>
		<h2 {id} class="mb-2 text-lg font-medium">{title}</h2>
		<ul class="{cardClass} divide-y divide-stone-200 overflow-hidden dark:divide-stone-800">
			{#each links as { name, about, href, isOutside } (name)}
				<li>
					<!-- eslint-disable svelte/no-navigation-without-resolve -- resolved above -->
					<a
						{href}
						{...isOutside ? { target: '_blank', rel: 'noopener noreferrer' } : {}}
						class="flex items-center gap-3 px-4 py-3 hover:bg-stone-100 dark:hover:bg-stone-800"
					>
						<span class="min-w-0 flex-1">
							<span class="block font-medium">{name}</span>
							<span class="block text-sm text-stone-600 dark:text-stone-400">{about}</span>
						</span>
						<svg
							viewBox="0 0 24 24"
							class="size-5 shrink-0 text-stone-500"
							fill="none"
							stroke="currentColor"
							stroke-width="2"
							stroke-linecap="round"
							stroke-linejoin="round"
							aria-hidden="true"
						>
							<path d={isOutside ? 'M9 7h8v8M17 7L7 17' : 'M9 5l7 7-7 7'} />
						</svg>
					</a>
				</li>
			{/each}
		</ul>
	</section>
{/snippet}

<h1 class="text-2xl font-semibold tracking-tight sm:text-3xl">Menu</h1>
{@render group('Budget', 'budget', BUDGET)}
{@render group('Manage', 'manage', MANAGE)}
{@render group('Settings', 'settings', SETTINGS)}
{@render group('About', 'about', about)}
<p class="text-center text-sm text-stone-600 dark:text-stone-400">Version {data.version}</p>
