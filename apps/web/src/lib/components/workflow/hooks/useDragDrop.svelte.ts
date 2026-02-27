import type { Node } from '@xyflow/svelte';

interface FlowActions {
	screenToFlowPosition: (pos: { x: number; y: number }) => { x: number; y: number };
}

export function useDragDropHandlers(
	flow: FlowActions,
	getDragType: () => string | null,
	onNodeCreated: (nodes: Node[], newNode: Node) => Node[]
) {
	function onDragOver(event: DragEvent) {
		event.preventDefault();
		if (event.dataTransfer) {
			event.dataTransfer.dropEffect = 'move';
		}
	}

	function onDrop(event: DragEvent, currentNodes: Node[]): Node[] {
		event.preventDefault();

		const dragType = getDragType();
		if (!dragType) return currentNodes;

		const position = flow.screenToFlowPosition({
			x: event.clientX,
			y: event.clientY
		});

		const nodeId = `${dragType}-${crypto.randomUUID()}`;

		const newNode = {
			id: nodeId,
			type: dragType,
			position,
			data: { label: `${dragType} node` },
			origin: [0.5, 0.0]
		} satisfies Node;

		return onNodeCreated(currentNodes, newNode);
	}

	return { onDragOver, onDrop };
}
