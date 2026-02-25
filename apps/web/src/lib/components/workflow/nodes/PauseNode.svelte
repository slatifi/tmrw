<script lang="ts">
	import { Position, useNodeConnections } from '@xyflow/svelte';
	import Handle from './handles/Handle.svelte';
	import Pause from './outlines/Pause.svelte';

	const connections = useNodeConnections({ handleType: 'source' });
	let isConnectable = $derived(connections.current.length === 0);
</script>

<div>
	<Handle type="target" position={Position.Left} />
	<Pause className="focus:border-orange-500" />
	<Handle type="source" position={Position.Right} {isConnectable} />
</div>
