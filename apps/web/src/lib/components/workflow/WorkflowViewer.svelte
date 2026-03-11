<script lang="ts">
	import { Controls, SvelteFlow, type Node, type Edge, type NodeTypes } from '@xyflow/svelte';
	import '@xyflow/svelte/dist/style.css';

	import RecommendationNode from './nodes/RecommendationNode.svelte';
	import DecisionNode from './nodes/DecisionNode.svelte';
	import ChoiceNode from './nodes/ChoiceNode.svelte';
	import StartNode from './nodes/StartNode.svelte';
	import PauseNode from './nodes/PauseNode.svelte';
	import StopNode from './nodes/StopNode.svelte';

	import type { WorkflowData } from '@repo/shared-types';
	import { deserialise } from './serialise';

	interface Props {
		initialWorkflow: WorkflowData | null;
	}

	let { initialWorkflow }: Props = $props();

	const initial = initialWorkflow ? deserialise(initialWorkflow) : { nodes: [], edges: [] };
	let nodes: Node[] = $state.raw(initial.nodes);
	let edges: Edge[] = $state.raw(initial.edges);

	const nodeTypes: NodeTypes = {
		recommendation: RecommendationNode,
		decision: DecisionNode,
		choice: ChoiceNode,
		// @ts-expect-error - no props required
		start: StartNode,
		pause: PauseNode,
		stop: StopNode
	};
</script>

<div class="workflow-flow h-full bg-none">
	<SvelteFlow
		bind:nodes
		bind:edges
		{nodeTypes}
		defaultEdgeOptions={{
			markerEnd: { type: 'arrowclosed', color: 'black' },
			class: 'stroke-black focus:stroke-orange-500'
		}}
		zoomOnDoubleClick={false}
		nodesDraggable={false}
		deleteKey={null}
		fitView
		minZoom={0.5}
		maxZoom={1.5}
		style="width: 100%; height: 100%; background: none;"
	>
		<Controls />
	</SvelteFlow>
</div>

<style>
	:global(.svelte-flow__attribution) {
		display: none !important;
	}

	:global(.workflow-flow .svelte-flow__edge path) {
		stroke: inherit !important;
	}

	:global(.workflow-flow .svelte-flow__edge-label) {
		pointer-events: none !important;
		max-width: 160px;
		white-space: normal;
		word-wrap: break-word;
		text-align: center;
		font-size: 10px;
		line-height: 1.3;
	}
</style>
