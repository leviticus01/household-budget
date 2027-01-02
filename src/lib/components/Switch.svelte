<script lang="ts">
	interface Props {
		name: string;
		label: string;
		help?: string;
		checked: boolean;
	}

	let { name, label, help, checked = $bindable() }: Props = $props();
	const id = $props.id();
</script>

<div class="flex items-center gap-3">
	<div class="min-w-0 flex-1">
		<label for={id} class="font-medium lg:text-sm">{label}</label>
		{#if help}
			<p id="{id}-help" class="text-sm text-stone-600 lg:text-[0.8125rem] dark:text-stone-400">
				{help}
			</p>
		{/if}
	</div>
	<input
		{id}
		{name}
		type="checkbox"
		role="switch"
		aria-describedby={help ? `${id}-help` : undefined}
		bind:checked
		class="relative h-8 w-14 shrink-0 cursor-pointer appearance-none rounded-full bg-stone-400 transition-colors before:absolute before:top-1 before:left-1 before:size-6 before:rounded-full before:bg-white before:transition-transform checked:bg-emerald-700 checked:before:translate-x-6 lg:h-6 lg:w-10 lg:before:size-4 lg:checked:before:translate-x-4 dark:bg-stone-600 dark:checked:bg-emerald-600"
	/>
</div>
