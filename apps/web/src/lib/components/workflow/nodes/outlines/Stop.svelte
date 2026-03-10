<script lang="ts">
	import { cn } from '$lib/utils';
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
		'relative m-1 flex cursor-move items-center justify-center rounded-full border border-solid bg-black outline-4 outline-white',
		error ? 'border-red-500 shadow-[0_0_0_5px_red]' : 'border-black shadow-[0_0_0_5px_black]',
		className
	)}
	style="width: {2.5 * scale}rem; height: {2.5 * scale}rem; transform-origin: center;"
	{draggable}
	ondragstart={onDragStart}
	role="button"
	tabindex="0"
></div>
