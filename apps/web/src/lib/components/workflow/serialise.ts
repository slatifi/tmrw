import type { Node, Edge } from '@xyflow/svelte';
import type { WorkflowData, WorkflowNode, WorkflowEdge, EdgeConstraint } from '@repo/shared-types';
import { DEFAULT_WORKFLOW } from '@repo/shared-types';
import { constraintToLabel } from './constraint-labels';

export function serialise(nodes: Node[], edges: Edge[]): WorkflowData {
	if (nodes.length === 0) {
		return DEFAULT_WORKFLOW;
	}

	const idMap = new Map<string, string>();
	let nextId = 1;

	const startNode = nodes.find((n) => n.type === 'start');
	if (startNode) {
		idMap.set(startNode.id, String(nextId++));
	}

	for (const node of nodes) {
		if (!idMap.has(node.id)) {
			idMap.set(node.id, String(nextId++));
		}
	}

	const serialisedNodes: WorkflowNode[] = nodes.map((node) => {
		// eslint-disable-next-line @typescript-eslint/no-unused-vars -- remove unused props
		const { validationError, label, ...cleanData } = (node.data ?? {}) as Record<string, unknown>;
		return {
			id: idMap.get(node.id)!,
			type: node.type as WorkflowNode['type'],
			position: {
				x: Math.round(node.position.x),
				y: Math.round(node.position.y)
			},
			data: cleanData
		};
	});

	let edgeId = 1;
	const serialisedEdges: WorkflowEdge[] = edges.map((edge) => {
		const result: WorkflowEdge = {
			id: String(edgeId++),
			source: idMap.get(edge.source)!,
			target: idMap.get(edge.target)!
		};
		if (edge.data && Object.keys(edge.data).length > 0) {
			result.data = edge.data as Record<string, unknown>;
		}
		return result;
	});

	return { nodes: serialisedNodes, edges: serialisedEdges };
}

export function deserialise(workflow: WorkflowData): { nodes: Node[]; edges: Edge[] } {
	const nodes: Node[] = workflow.nodes.map((n) => ({
		id: n.id,
		type: n.type,
		position: { x: n.position.x, y: n.position.y },
		data: { ...n.data },
		origin: [0.0, 0.0] as [number, number]
	}));

	const edges: Edge[] = workflow.edges.map((e) => {
		const edge: Edge = {
			id: e.id,
			source: e.source,
			target: e.target
		};
		if (e.data) {
			edge.data = e.data;
			if (e.data.constraint) {
				edge.label = constraintToLabel(e.data.constraint as EdgeConstraint);
			}
		}
		return edge;
	});

	return { nodes, edges };
}
