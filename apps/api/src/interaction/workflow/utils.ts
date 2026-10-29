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
import { PathEdgeCondition, WorkflowIndex } from './types';
import { generateForwardAdjacencyList } from '@/cig/guideline/transpiler/utils';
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

export function edgeKey(source: string, target: string): string {
	return `${source}->${target}`;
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
	let cursor = 0;

	while (cursor < queue.length) {
		const current = queue[cursor++]!;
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

export function setDifference(left: Set<string>, right: Set<string>): string[] {
	const result: string[] = [];
	for (const value of left) {
		if (!right.has(value)) {
			result.push(value);
		}
	}
	return result;
}

export function buildWorkflowIndex(workflow: WorkflowData): WorkflowIndex {
	const adj = generateForwardAdjacencyList(workflow);
	const nodeMap = buildNodeMap(workflow);
	const edgeMap = new Map<string, WorkflowEdge>();
	const decisionConditionGroups = new Map<string, ConditionGroup[]>();
	let startNodeId: string | null = null;

	for (const node of workflow.nodes) {
		if (startNodeId === null && node.type === 'start') {
			startNodeId = node.id;
		}
		if (node.type === 'decision') {
			decisionConditionGroups.set(node.id, []);
		}
	}

	for (const edge of workflow.edges) {
		edgeMap.set(edgeKey(edge.source, edge.target), edge);

		const sourceNode = nodeMap.get(edge.source);
		if (sourceNode?.type !== 'decision') continue;

		const constraint = getEdgeConstraint(edge);
		if (
			constraint &&
			!constraint.isDefault &&
			constraint.conditionGroup &&
			constraint.conditionGroup.conditions.length > 0
		) {
			decisionConditionGroups.get(sourceNode.id)?.push(constraint.conditionGroup);
		}
	}

	return {
		adj,
		nodeMap,
		edgeMap,
		startNodeId,
		decisionConditionGroups
	};
}

export function createBaseGuidelineCondition(snomedCode: string): PathEdgeCondition {
	return {
		kind: 'group',
		group: {
			operator: 'AND',
			conditions: [
				{
					type: 'code_check',
					snomedCode,
					snomedDisplay: '',
					has: true
				}
			]
		}
	};
}
