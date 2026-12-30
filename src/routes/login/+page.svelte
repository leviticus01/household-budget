<script lang="ts">
	import { APP_NAME, pageTitle } from '#lib/page-title.ts';
	import { alertClass, cardClass, inputClass, primaryButtonClass } from '#lib/components/styles.ts';
	import type { PageProps } from './$types';

	let { form }: PageProps = $props();
</script>

<svelte:head>
	<title>{pageTitle('Sign in')}</title>
</svelte:head>

<main class="mx-auto flex max-w-sm flex-col gap-6 px-4 py-12 sm:py-24">
	<h1 class="text-2xl font-semibold tracking-tight">{APP_NAME}</h1>

	<form method="POST" class="{cardClass} flex flex-col gap-4 p-4 sm:p-6">
		{#if form?.message}
			<p role="alert" class={alertClass}>{form.message}</p>
		{/if}

		<label class="flex flex-col gap-1">
			<span class="text-sm font-medium">Username</span>
			<input
				name="username"
				value={form?.username ?? ''}
				required
				autocomplete="username"
				autocapitalize="none"
				spellcheck="false"
				class={inputClass}
			/>
		</label>

		<label class="flex flex-col gap-1">
			<span class="text-sm font-medium">Password</span>
			<input
				name="password"
				type="password"
				required
				autocomplete="current-password"
				class={inputClass}
			/>
		</label>

		<button class={primaryButtonClass}>Sign in</button>
	</form>
</main>
