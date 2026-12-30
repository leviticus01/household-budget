<script lang="ts">
	import SettingsHeading from '#lib/components/SettingsHeading.svelte';
	import { cardClass } from '#lib/components/styles.ts';
	import { pageTitle } from '#lib/page-title.ts';
	import type { Phrase } from '#lib/release-notes.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>{pageTitle("What's new")}</title>
</svelte:head>

{#snippet words(phrase: Phrase)}
	{#each phrase as { text, isBold }, i (i)}{#if isBold}<strong class="font-semibold">
				{text}
			</strong>{:else}{text}{/if}{/each}
{/snippet}

<SettingsHeading title="What's new" />

{#each data.releases as { version, day, about, groups } (version)}
	<section aria-labelledby="v{version}" class="{cardClass} flex flex-col gap-4 p-4">
		<div class="flex flex-wrap items-baseline justify-between gap-x-3">
			<h2 id="v{version}" class="text-lg font-medium">Version {version}</h2>
			<p class="text-sm text-stone-600 dark:text-stone-400">{day}</p>
		</div>
		{#each about as phrase, i (i)}
			<p>{@render words(phrase)}</p>
		{/each}
		{#each groups as { title, notes } (title)}
			<div>
				<h3 class="font-medium">{title}</h3>
				<ul class="mt-1 list-disc space-y-1 pl-5">
					{#each notes as note, i (i)}
						<li class="wrap-anywhere">{@render words(note)}</li>
					{/each}
				</ul>
			</div>
		{/each}
	</section>
{/each}
