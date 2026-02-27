<script lang="ts">
	import { Position, useNodeConnections, type NodeProps } from '@xyflow/svelte';
	import Handle from './handles/Handle.svelte';
	import Pause from './outlines/Pause.svelte';
	import * as Tooltip from '$lib/components/ui/tooltip';

	let { data }: NodeProps = $props();

	const validationError = $derived(data?.validationError ?? null);

	const connections = useNodeConnections({ handleType: 'source' });
	let isConnectable = $derived(connections.current.length === 0);
</script>

<div>
	<Handle type="target" position={Position.Left} />
	{#if validationError}
		<Tooltip.Provider>
			<Tooltip.Root delayDuration={200}>
				<Tooltip.Trigger>
					<Pause
						className="focus:border-orange-500 focus:shadow-[0_0_0_3px_#ff6900]"
						error={true}
					/>
				</Tooltip.Trigger>
				<Tooltip.Content
					class="border border-border bg-white text-foreground shadow-md"
					arrowClasses="bg-white"
				>
					<p class="text-sm text-destructive">{validationError}</p>
				</Tooltip.Content>
			</Tooltip.Root>
		</Tooltip.Provider>
	{:else}
		<Pause className="focus:border-orange-500 focus:shadow-[0_0_0_3px_#ff6900]" />
	{/if}
	<Handle type="source" position={Position.Right} {isConnectable} />
</div>
