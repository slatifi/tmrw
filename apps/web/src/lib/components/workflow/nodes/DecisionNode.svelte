<script lang="ts">
	import { Position } from '@xyflow/svelte';
	import Decision from './outlines/Decision.svelte';
	import Handle from './handles/Handle.svelte';
</script>

<div>
	<Handle type="target" position={Position.Left} />
	<Decision className="focus:stroke-orange-500" />
	<Handle type="source" position={Position.Right} />
</div>
