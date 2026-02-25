<script lang="ts">
	import { cn } from '$lib/utils';
	import { HourglassIcon } from '@lucide/svelte';
	import { type BaseOutline } from './types';

	interface Props extends BaseOutline {
		scale?: number;
		className?: string;
	}

	let { draggable = false, onDragStart = () => {}, scale = 1, className = '' }: Props = $props();
</script>

<div
	class={cn(
		'relative m-1 flex cursor-move items-center justify-center rounded-full border border-solid border-black shadow-[0_0_0_3px_black] outline-2 outline-white',
		className
	)}
	style="width: {3.5 * scale}rem; height: {3.5 * scale}rem; transform-origin: center;"
	{draggable}
	ondragstart={onDragStart}
	role="button"
	tabindex="0"
>
	<HourglassIcon class="h-full w-full" style="padding: {0.7 * scale}rem;" />
</div>
