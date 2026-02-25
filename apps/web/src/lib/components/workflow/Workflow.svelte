<script lang="ts">
	import {
		Controls,
		Panel,
		SvelteFlow,
		useSvelteFlow,
		type Node,
		type NodeTypes
	} from '@xyflow/svelte';
	import '@xyflow/svelte/dist/style.css';

	import { useDragAndDrop } from './DragAndDrop.svelte';
	import Toolbar from './Toolbar.svelte';

	import RecommendationNode from './nodes/RecommendationNode.svelte';
	import DecisionNode from './nodes/DecisionNode.svelte';
	import ChoiceNode from './nodes/ChoiceNode.svelte';
	import StartNode from './nodes/StartNode.svelte';
	import PauseNode from './nodes/PauseNode.svelte';

	let nodes: Node[] = $state([
		{
			id: '1',
			type: 'start',
			position: { x: 0, y: 0 },
			data: {},
			origin: [0.5, 0.0]
		}
	]);
	let edges = $state([]);

	const { screenToFlowPosition } = useSvelteFlow();
	const dragType = useDragAndDrop();

	const nodeTypes: NodeTypes = {
		// @ts-expect-error Not supporting all the props
		recommendation: RecommendationNode,
		// @ts-expect-error Not supporting all the props
		decision: DecisionNode,
		// @ts-expect-error Not supporting all the props
		choice: ChoiceNode,
		// @ts-expect-error Not supporting all the props
		start: StartNode,
		// @ts-expect-error Not supporting all the props
		pause: PauseNode
	};

	const onDragOver = (event: DragEvent) => {
		event.preventDefault();

		if (event.dataTransfer) {
			event.dataTransfer.dropEffect = 'move';
		}
	};

	const onDrop = (event: DragEvent) => {
		event.preventDefault();

		if (!dragType.current) {
			return;
		}

		const position = screenToFlowPosition({
			x: event.clientX,
			y: event.clientY
		});

		const newNode = {
			id: `${Math.random()}`,
			type: dragType.current,
			position,
			data: { label: `${dragType.current} node` },
			origin: [0.5, 0.0]
		} satisfies Node;

		nodes = [...nodes, newNode];
	};
</script>

<div class="h-full bg-none">
	<SvelteFlow
		bind:nodes
		bind:edges
		{nodeTypes}
		defaultEdgeOptions={{
			markerEnd: { type: 'arrowclosed', color: 'black' },
			class: 'stroke-black focus:stroke-orange-500'
		}}
		ondragover={onDragOver}
		ondrop={onDrop}
		fitView
		minZoom={0.5}
		maxZoom={2}
		style="width: 100%; height: 100%; background: none;"
	>
		<Controls />
		<Panel position="center-left">
			<Toolbar />
		</Panel>
	</SvelteFlow>
</div>

<style>
	:global(.djs-parent svg) {
		outline: none !important;
		border: none !important;
	}

	:global(.bjs-powered-by) {
		display: none !important;
	}

	:global(.svelte-flow__attribution) {
		display: none !important;
	}

	:global(.svelte-flow__edge path) {
		stroke: inherit !important;
	}
</style>
