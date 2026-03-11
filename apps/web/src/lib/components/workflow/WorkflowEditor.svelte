<script lang="ts">
	import {
		Controls,
		Panel,
		SvelteFlow,
		useSvelteFlow,
		type Node,
		type Edge,
		type NodeTypes,
		type Connection
	} from '@xyflow/svelte';
	import '@xyflow/svelte/dist/style.css';

	import { useDragAndDrop } from './DragAndDrop.svelte';
	import NodeTray from './NodeTray.svelte';

	import RecommendationNode from './nodes/RecommendationNode.svelte';
	import DecisionNode from './nodes/DecisionNode.svelte';
	import ChoiceNode from './nodes/ChoiceNode.svelte';
	import StartNode from './nodes/StartNode.svelte';
	import PauseNode from './nodes/PauseNode.svelte';
	import StopNode from './nodes/StopNode.svelte';

	import RecommendationNodeModal from './modals/RecommendationNodeModal.svelte';
	import EdgeConstraintModal from './modals/EdgeConstraintModal.svelte';

	import type { RecommendationWithRelations, WorkflowData } from '@repo/shared-types';
	import type { RecommendationNodeData } from './types';

	import { useRecommendationModal } from './hooks/useRecommendationModal.svelte';
	import { useEdgeConstraintModal } from './hooks/useEdgeConstraintModal.svelte';
	import { useDoubleClick } from './hooks/useDoubleClick.svelte';
	import { useDragDropHandlers } from './hooks/useDragDrop.svelte';
	import { deserialise } from './serialise';

	interface Props {
		isDirty: boolean;
		recommendations: RecommendationWithRelations[];
		snomedDisplayMap: Map<string, string>;
		initialWorkflow: WorkflowData | null;
	}

	let {
		recommendations,
		snomedDisplayMap,
		initialWorkflow,
		isDirty = $bindable(false)
	}: Props = $props();

	const initial = initialWorkflow ? deserialise(initialWorkflow) : { nodes: [], edges: [] };
	let nodes: Node[] = $state.raw(initial.nodes);
	let edges: Edge[] = $state.raw(initial.edges);

	function markDirty() {
		if (!isDirty) {
			isDirty = true;
		}
	}

	const { screenToFlowPosition, updateNodeData, deleteElements, getNodes, getEdges, updateEdge } =
		useSvelteFlow();
	const dragType = useDragAndDrop();

	const nodeTypes: NodeTypes = {
		recommendation: RecommendationNode,
		decision: DecisionNode,
		choice: ChoiceNode,
		// @ts-expect-error - no props required
		start: StartNode,
		pause: PauseNode,
		stop: StopNode
	};

	const recModal = useRecommendationModal({ updateNodeData, deleteElements });
	const edgeModal = useEdgeConstraintModal({ getEdges, updateEdge, deleteElements });

	const { handleNodeClick, handleEdgeClick } = useDoubleClick({
		onNodeDoubleClick(node: Node) {
			if (node.type === 'recommendation') {
				recModal.openForEdit(node.id, node.data as unknown as RecommendationNodeData);
			}
		},
		onEdgeDoubleClick(edge: Edge) {
			const sourceNode = getNodes([edge.source])[0];
			if (sourceNode?.type === 'decision') {
				edgeModal.openForEdit(edge);
			}
		}
	});

	const { onDragOver, onDrop: handleDrop } = useDragDropHandlers(
		{ screenToFlowPosition },
		() => dragType.current,
		(currentNodes, newNode) => {
			if (newNode.type === 'recommendation') {
				requestAnimationFrame(() => {
					recModal.openForNew(newNode.id);
				});
			}

			markDirty();
			return [...currentNodes, newNode];
		}
	);

	function onDrop(event: DragEvent) {
		nodes = handleDrop(event, nodes);
	}

	function handleConnect(connection: Connection) {
		markDirty();
		const sourceNode = getNodes([connection.source])[0];
		if (sourceNode?.type === 'decision') {
			const currentEdges = getEdges();
			const newEdge = currentEdges.find(
				(e: Edge) => e.source === connection.source && e.target === connection.target
			);
			if (newEdge) {
				edgeModal.openForNew(newEdge.id, connection.source);
			}
		}
	}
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
		ondragover={onDragOver}
		ondrop={onDrop}
		onnodeclick={handleNodeClick}
		onedgeclick={handleEdgeClick}
		onconnect={handleConnect}
		ondelete={markDirty}
		onnodedragstop={markDirty}
		zoomOnDoubleClick={false}
		fitView
		minZoom={0.5}
		maxZoom={1.5}
		style="width: 100%; height: 100%; background: none;"
	>
		<Controls />
		<Panel position="center-left">
			<NodeTray />
		</Panel>
	</SvelteFlow>
</div>

<RecommendationNodeModal
	bind:open={recModal.open}
	isEdit={recModal.isEdit}
	{recommendations}
	{snomedDisplayMap}
	initialActionType={recModal.initialActionType}
	initialRecommendationId={recModal.initialRecommendationId}
	onConfirm={(result) => {
		markDirty();
		recModal.confirm(result);
	}}
	onCancel={recModal.cancel}
/>

<EdgeConstraintModal
	bind:open={edgeModal.open}
	hasOtherEdges={edgeModal.hasOtherEdges}
	hasExistingDefault={edgeModal.hasExistingDefault}
	initialConstraint={edgeModal.initialConstraint}
	onConfirm={(constraint, label) => {
		markDirty();
		edgeModal.confirm(constraint, label);
	}}
	onCancel={edgeModal.cancel}
/>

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
