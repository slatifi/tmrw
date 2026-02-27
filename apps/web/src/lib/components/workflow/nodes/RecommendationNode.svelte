<script lang="ts">
	import { Position, useNodeConnections, type NodeProps } from '@xyflow/svelte';
	import Recommendation from './outlines/Recommendation.svelte';
	import Handle from './handles/Handle.svelte';
	import * as Tooltip from '$lib/components/ui/tooltip';
	import type { RecommendationNodeData } from '../types';

	let { data }: NodeProps = $props();

	const typedData = $derived(data as unknown as RecommendationNodeData | undefined);
	const displayName = $derived(typedData?.displayName || '');
	const actionType = $derived(typedData?.actionType || '');
	const validationError = $derived(typedData?.validationError ?? null);

	const connections = useNodeConnections({ handleType: 'source' });
	let isConnectable = $derived(connections.current.length === 0);
</script>

<div>
	<Handle type="target" position={Position.Left} />
	{#if validationError}
		<Tooltip.Provider>
			<Tooltip.Root delayDuration={200}>
				<Tooltip.Trigger>
					<Recommendation
						name={displayName}
						{actionType}
						className="focus:border-orange-500"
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
		<Recommendation name={displayName} {actionType} className="focus:border-orange-500" />
	{/if}
	<Handle type="source" position={Position.Right} {isConnectable} />
</div>
