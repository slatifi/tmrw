import {
	WorkflowData,
	WorkflowNode,
	RecommendationNodeData,
	ActionType,
	WorkflowEdge,
	ConditionGroup,
	DecisionEdgeData
} from '@repo/shared-types';
export { generateForwardAdjacencyList } from '@/cig/guideline/transpiler/utils';

export function pairKey(a: number, b: number): string {
	return `${Math.min(a, b)},${Math.max(a, b)}`;
}

export function buildNodeMap(workflow: WorkflowData): Map<string, WorkflowNode> {
	return new Map(workflow.nodes.map((n) => [n.id, n]));
}

export function getRecommendationId(node: WorkflowNode): number | null {
	if (node.type !== 'recommendation') return null;
	const data = node.data as unknown as RecommendationNodeData;
	return data?.recommendationId ?? null;
}

export function getActionType(node: WorkflowNode): ActionType | null {
	if (node.type !== 'recommendation') return null;
	const data = node.data as unknown as RecommendationNodeData;
	return data?.actionType ?? null;
}

export function getEdgeBetween(
	workflow: WorkflowData,
	source: string,
	target: string
): WorkflowEdge | undefined {
	return workflow.edges.find((e) => e.source === source && e.target === target);
}

export function getEdgeConditionGroup(edge: WorkflowEdge): ConditionGroup | undefined {
	const data = edge.data as unknown as DecisionEdgeData | undefined;
	return data?.constraint?.conditionGroup;
}

export function collectReachableRecIds(
	startNodeId: string,
	adj: Record<string, string[]>,
	nodeMap: Map<string, WorkflowNode>
): number[] {
	const recIds: number[] = [];
	const visited = new Set<string>();
	const queue = [startNodeId];

	while (queue.length > 0) {
		const current = queue.shift()!;
		if (visited.has(current)) continue;
		visited.add(current);

		const node = nodeMap.get(current);
		if (node) {
			const recId = getRecommendationId(node);
			if (recId !== null) recIds.push(recId);
		}

		const children = adj[current] || [];
		for (const child of children) {
			if (!visited.has(child)) queue.push(child);
		}
	}

	return recIds;
}
