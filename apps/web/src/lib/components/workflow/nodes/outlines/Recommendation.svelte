<script lang="ts">
	import { cn } from '$lib/utils';
	import { type BaseOutline } from './types';
	import { PillIcon } from '@lucide/svelte';

	interface Props extends BaseOutline {
		name?: string;
		scale?: number;
		className?: string;
	}

	let {
		name = '',
		draggable = false,
		onDragStart = () => {},
		scale = 1,
		className = ''
	}: Props = $props();
</script>

<div style="width: {7 * scale}rem; height: {5 * scale}rem;">
	<div
		class={cn(
			'relative flex h-20 w-28 cursor-move items-center justify-center rounded-lg border border-black bg-white text-center',
			className
		)}
		style="transform: scale({scale}); transform-origin: top left;"
		{draggable}
		ondragstart={onDragStart}
		role="button"
		tabindex="0"
	>
		<PillIcon class="absolute top-2 left-2 h-4 w-4 flex-shrink-0" />
		{#if name}
			<div class="line-clamp-2 overflow-hidden px-2 text-xs text-ellipsis">
				Recommended: {name}
			</div>
		{/if}
	</div>
</div>
