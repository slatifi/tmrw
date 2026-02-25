<script lang="ts">
	import { Position } from '@xyflow/svelte';
	import Choice from './outlines/Choice.svelte';
	import Handle from './handles/Handle.svelte';
</script>

<div>
	<Handle type="target" position={Position.Left} />
	<Choice className="focus:stroke-orange-500" />
	<Handle type="source" position={Position.Right} />
</div>
