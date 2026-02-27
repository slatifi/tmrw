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
		'relative flex cursor-move items-center justify-center',
		error ? 'stroke-red-500' : 'stroke-black',
		className
	)}
	style="width: {4.5 * scale}rem; height: {4.5 * scale}rem; transform-origin: center;"
	{draggable}
	ondragstart={onDragStart}
	role="button"
	tabindex="0"
>
	<svg class="absolute inset-0 h-full w-full stroke-inherit" viewBox="0 0 48 48">
		<polygon
			points="24,0 48,24 24,48 0,24"
			fill="white"
			stroke-width={error ? '2' : '1'}
			vector-effect="non-scaling-stroke"
		/>
	</svg>
	<span
		class="relative z-10 flex items-center justify-center font-bold"
		style="font-size: {2 * scale}rem;">X</span
	>
</div>
