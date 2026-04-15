import {
	WorkflowData,
	WorkflowNode,
	RecommendationNodeData,
	ActionType,
	WorkflowEdge,
	ConditionGroup,
	DecisionEdgeData,
	EdgeConstraint
} from '@repo/shared-types';
export { generateForwardAdjacencyList } from '@/cig/guideline/transpiler/utils';

export function pairKey(a: number, b: number): string {
	return `${Math.min(a, b)},${Math.max(a, b)}`;
}

export function nodePairKey(a: string, b: string): string {
	return a < b ? `${a},${b}` : `${b},${a}`;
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

export function getEdgeConstraint(edge: WorkflowEdge): EdgeConstraint | undefined {
	const data = edge.data as unknown as DecisionEdgeData | undefined;
	return data?.constraint;
}

export function collectReachableRecNodeIds(
	startNodeId: string,
	adj: Record<string, string[]>,
	nodeMap: Map<string, WorkflowNode>
): string[] {
	const nodeIds: string[] = [];
	const visited = new Set<string>();
	const queue = [startNodeId];

	while (queue.length > 0) {
		const current = queue.shift()!;
		if (visited.has(current)) continue;
		visited.add(current);

		const node = nodeMap.get(current);
		if (node && getRecommendationId(node) !== null) {
			nodeIds.push(current);
		}

		const children = adj[current] || [];
		for (const child of children) {
			if (!visited.has(child)) queue.push(child);
		}
	}

	return nodeIds;
}

export function mapNodeKeysToRecKeys(
	nodeKeys: Set<string>,
	nodeMap: Map<string, WorkflowNode>
): Set<string> {
	const recKeys = new Set<string>();
	for (const pair of nodeKeys) {
		const [nA, nB] = pair.split(',');
		const nodeA = nodeMap.get(nA);
		const nodeB = nodeMap.get(nB);
		if (!nodeA || !nodeB) continue;
		const recA = getRecommendationId(nodeA);
		const recB = getRecommendationId(nodeB);
		if (recA === null || recB === null) continue;
		recKeys.add(pairKey(recA, recB));
	}
	return recKeys;
}

export function getDecisionNodeConditionGroups(
	node: WorkflowNode,
	children: string[],
	workflow: WorkflowData
): ConditionGroup[] {
	if (node.type !== 'decision') return [];

	const conditionGroups: ConditionGroup[] = [];
	for (const childId of children) {
		const edge = getEdgeBetween(workflow, node.id, childId);
		if (!edge) continue;
		const constraint = getEdgeConstraint(edge);
		if (
			constraint &&
			!constraint.isDefault &&
			constraint.conditionGroup &&
			constraint.conditionGroup.conditions.length > 0
		) {
			conditionGroups.push(constraint.conditionGroup);
		}
	}

	return conditionGroups;
}
