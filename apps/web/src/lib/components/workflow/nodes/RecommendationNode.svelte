<script lang="ts">
	import { Position, useNodeConnections } from '@xyflow/svelte';
	import Recommendation from './outlines/Recommendation.svelte';
	import Handle from './handles/Handle.svelte';

	const connections = useNodeConnections({ handleType: 'source' });
	let isConnectable = $derived(connections.current.length === 0);
</script>

<div>
	<Handle type="target" position={Position.Left} />
	<Recommendation
		name="A really long name that I won't be able to finish"
		className="focus:border-orange-500"
	/>
	<Handle type="source" position={Position.Right} {isConnectable} />
</div>
