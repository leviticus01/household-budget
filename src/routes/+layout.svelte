<script lang="ts">
	import './layout.css';
	import { page } from '$app/state';
	import type { Preferences } from '#lib/domain/preferences.ts';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	/** The header's color, for the phone's status bar above it. Nobody has a theme before signing in. */
	const BARS = { light: '#ffffff', dark: '#1c1917' } as const;
	const theme = $derived(
		(page.data as { preferences?: Preferences }).preferences?.theme ?? 'system'
	);
</script>

<svelte:head>
	{#if theme === 'system'}
		<meta name="theme-color" content={BARS.light} media="(prefers-color-scheme: light)" />
		<meta name="theme-color" content={BARS.dark} media="(prefers-color-scheme: dark)" />
	{:else}
		<meta name="theme-color" content={BARS[theme]} />
	{/if}
</svelte:head>

<!-- On its side, a phone's camera takes up part of the screen -->
<div
	class="min-h-dvh bg-stone-50 pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)] text-stone-900 dark:bg-stone-950 dark:text-stone-100"
>
	{@render children()}
</div>
