<script lang="ts">
	import { Position, type NodeProps } from '@xyflow/svelte';
	import Handle from './handles/Handle.svelte';
	import Stop from './outlines/Stop.svelte';
	import * as Tooltip from '$lib/components/ui/tooltip';

	let { data }: NodeProps = $props();

	const validationError = $derived(data?.validationError ?? null);
</script>

<div>
	<Handle type="target" position={Position.Left} />
	{#if validationError}
		<Tooltip.Provider>
			<Tooltip.Root delayDuration={200}>
				<Tooltip.Trigger>
					<Stop className="focus:border-orange-500 focus:shadow-[0_0_0_5px_#ff6900]" error={true} />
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
		<Stop className="focus:border-orange-500 focus:shadow-[0_0_0_5px_#ff6900]" />
	{/if}
</div>
