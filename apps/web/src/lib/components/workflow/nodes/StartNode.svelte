<script lang="ts">
	import { Position, useNodeConnections } from '@xyflow/svelte';
	import Handle from './handles/Handle.svelte';

	const connections = useNodeConnections({ handleType: 'source' });
	let isConnectable = $derived(connections.current.length === 0);
</script>

<div class="flex h-12 w-12 items-center justify-center rounded-full border-2 border-black">
	<Handle type="source" position={Position.Right} {isConnectable} />
</div>
