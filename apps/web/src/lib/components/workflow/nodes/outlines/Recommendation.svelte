<script lang="ts">
	import { cn } from '$lib/utils';
	import { type BaseOutline } from './types';
	import { PillIcon } from '@lucide/svelte';

	interface Props extends BaseOutline {
		name?: string;
		actionType?: string;
	}

	let {
		name = '',
		actionType = '',
		draggable = false,
		onDragStart = () => {},
		scale = 1,
		className = '',
		error = false
	}: Props = $props();
</script>

<div style="width: {7 * scale}rem; height: {5 * scale}rem;">
	<div
		class={cn(
			'relative flex h-20 w-28 cursor-move items-center justify-center rounded-lg border text-center',
			error ? 'border-2 border-red-500 bg-white' : 'border-black bg-white',
			className
		)}
		style="transform: scale({scale}); transform-origin: top left;"
		{draggable}
		ondragstart={onDragStart}
		role="button"
		tabindex="0"
	>
		<PillIcon class="absolute top-2 left-2 h-4 w-4 flex-shrink-0" />
		{#if actionType || name}
			<div class="flex flex-col items-center gap-0.5 px-2">
				{#if actionType}
					<span
						class={cn(
							'text-[10px] font-semibold uppercase',
							actionType === 'Start'
								? 'text-green-700'
								: actionType === 'Stop'
									? 'text-red-700'
									: 'text-muted-foreground'
						)}>{actionType}</span
					>
				{/if}
				{#if name}
					<span class="line-clamp-2 overflow-hidden text-[10px] leading-tight text-ellipsis"
						>{name}</span
					>
				{/if}
			</div>
		{/if}
	</div>
</div>
