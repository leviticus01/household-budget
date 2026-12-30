<script lang="ts">
	import { resolve } from '$app/paths';

	let { title }: { title: string } = $props();
</script>

<div>
	<a
		href={resolve('/(app)/settings')}
		class="-ml-1 inline-flex min-h-11 items-center gap-1 rounded-lg pr-2 font-medium text-emerald-800 hover:underline dark:text-emerald-400"
	>
		<svg
			viewBox="0 0 24 24"
			class="size-5"
			fill="none"
			stroke="currentColor"
			stroke-width="2"
			stroke-linecap="round"
			stroke-linejoin="round"
			aria-hidden="true"
		>
			<path d="M15 5l-7 7 7 7" />
		</svg>
		Settings
	</a>
	<h1 class="text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h1>
</div>
