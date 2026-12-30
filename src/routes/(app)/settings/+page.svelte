<script lang="ts">
	import { resolve } from '$app/paths';
	import { cardClass } from '#lib/components/styles.ts';
	import { pageTitle } from '#lib/page-title.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const SHARED = [
		{
			name: 'Budgets',
			about: 'What to plan for each year and month',
			href: resolve('/(app)/settings/budgets')
		},
		{
			name: 'Expected transactions',
			about: 'Bills, paychecks and others that repeat',
			href: resolve('/(app)/settings/expected')
		},
		{
			name: 'Categories',
			about: 'Add, rename, archive or delete',
			href: resolve('/(app)/settings/categories')
		},
		{
			name: 'Accounts',
			about: 'Add, rename, archive or delete',
			href: resolve('/(app)/settings/accounts')
		},
		{
			name: 'Audits',
			about: 'Check the running total against your real accounts',
			href: resolve('/(app)/settings/audits')
		}
	];
	const PERSONAL = [
		{
			name: 'Display',
			about: 'Theme, home screen, advanced mode and month cards',
			href: resolve('/(app)/settings/display')
		},
		{
			name: 'Password',
			about: 'Change it, and sign out other devices',
			href: resolve('/(app)/settings/password')
		}
	];
	const ABOUT = [
		{
			name: "What's new",
			about: 'What changed in each version',
			href: resolve('/(app)/settings/whats-new')
		}
	];
</script>

<svelte:head>
	<title>{pageTitle('Settings')}</title>
</svelte:head>

{#snippet group(title: string, id: string, links: typeof SHARED)}
	<section aria-labelledby={id}>
		<h2 {id} class="mb-2 text-lg font-medium">{title}</h2>
		<ul class="{cardClass} divide-y divide-stone-200 overflow-hidden dark:divide-stone-800">
			{#each links as { name, about, href } (name)}
				<li>
					<!-- eslint-disable svelte/no-navigation-without-resolve -- resolved above -->
					<a
						{href}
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
							<path d="M9 5l7 7-7 7" />
						</svg>
					</a>
				</li>
			{/each}
		</ul>
	</section>
{/snippet}

<h1 class="text-2xl font-semibold tracking-tight sm:text-3xl">Settings</h1>
{@render group('Household', 'household', SHARED)}
{@render group('Only for you', 'personal', PERSONAL)}
{@render group('About', 'about', ABOUT)}
<p class="text-center text-sm text-stone-600 dark:text-stone-400">Version {data.version}</p>
