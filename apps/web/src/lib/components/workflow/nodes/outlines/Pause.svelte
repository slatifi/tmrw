<script lang="ts">
	import { cn } from '$lib/utils';
	import { HourglassIcon } from '@lucide/svelte';
	import { type BaseOutline } from './types';

	let {
		draggable = false,
		onDragStart = () => {},
		scale = 1,
		className = '',
		error = false
	}: BaseOutline = $props();
</script>

<div
	class={cn(
		'relative m-1 flex cursor-move items-center justify-center rounded-full border border-solid outline-2 outline-white',
		error ? 'border-red-500 shadow-[0_0_0_3px_red]' : 'border-black shadow-[0_0_0_3px_black]',
		className
	)}
	style="width: {3 * scale}rem; height: {3 * scale}rem; transform-origin: center;"
	{draggable}
	ondragstart={onDragStart}
	role="button"
	tabindex="0"
>
	<HourglassIcon class="h-full w-full" style="padding: {0.7 * scale}rem;" />
</div>
