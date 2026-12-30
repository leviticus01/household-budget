<script lang="ts">
	import { secondaryButtonClass } from './styles.ts';

	interface Props {
		href: string;
		label: string;
		direction: 'back' | 'forward';
	}

	let { href, label, direction }: Props = $props();
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- the page resolves it -->
<a
	{href}
	aria-label={label}
	data-sveltekit-reset="false"
	class="{secondaryButtonClass} w-11 shrink-0 px-0!"
>
	<svg
		viewBox="0 0 24 24"
		class="size-6"
		fill="none"
		stroke="currentColor"
		stroke-width="2"
		stroke-linecap="round"
		stroke-linejoin="round"
		aria-hidden="true"
	>
		<path d={direction === 'back' ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'} />
	</svg>
</a>
