<script lang="ts">
	import { Handle, Position } from '@xyflow/svelte';

	interface HandleProps {
		type: 'source' | 'target';
		position: 'top' | 'right' | 'bottom' | 'left';
		isConnectable?: boolean;
		style?: string;
	}

	let { type, position, isConnectable = true, style = '' }: HandleProps = $props();

	const positionMap = {
		top: Position.Top,
		right: Position.Right,
		bottom: Position.Bottom,
		left: Position.Left
	};
</script>

<Handle {type} position={positionMap[position]} {isConnectable} {style} />

<style>
	:global(.svelte-flow .svelte-flow__node .svelte-flow__handle) {
		width: 8px;
		height: 8px;
		background: white;
		border: 1px solid black;
		z-index: 10;
	}
</style>
