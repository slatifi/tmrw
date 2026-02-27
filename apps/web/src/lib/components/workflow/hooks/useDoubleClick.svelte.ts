import type { Node, Edge } from '@xyflow/svelte';

const DBLCLICK_THRESHOLD = 300;

export function useDoubleClick(callbacks: {
	onNodeDoubleClick: (node: Node) => void;
	onEdgeDoubleClick: (edge: Edge) => void;
}) {
	let lastNodeClickTime = 0;
	let lastNodeClickId: string | null = null;

	let lastEdgeClickTime = 0;
	let lastEdgeClickId: string | null = null;

	function handleNodeClick({ node }: { node: Node; event: MouseEvent | TouchEvent }) {
		const now = Date.now();
		if (lastNodeClickId === node.id && now - lastNodeClickTime < DBLCLICK_THRESHOLD) {
			lastNodeClickId = null;
			lastNodeClickTime = 0;
			callbacks.onNodeDoubleClick(node);
		} else {
			lastNodeClickId = node.id;
			lastNodeClickTime = now;
		}
	}

	function handleEdgeClick({ edge }: { edge: Edge; event: MouseEvent }) {
		const now = Date.now();
		if (lastEdgeClickId === edge.id && now - lastEdgeClickTime < DBLCLICK_THRESHOLD) {
			lastEdgeClickId = null;
			lastEdgeClickTime = 0;
			callbacks.onEdgeDoubleClick(edge);
		} else {
			lastEdgeClickId = edge.id;
			lastEdgeClickTime = now;
		}
	}

	return { handleNodeClick, handleEdgeClick };
}
