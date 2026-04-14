import { WorkflowData } from '@repo/shared-types';
import {
	generateForwardAdjacencyList,
	buildNodeMap,
	getRecommendationId,
	pairKey,
	collectReachableRecIds,
	getActionType
} from './utils';
import { ActiveState, PathConditions, WorkflowAnalysis } from './types';
import { ExpandedGuideline } from '@/cig/guideline/entities/expanded-guideline.entity';
import { collectPathConditions, arePathConditionsMutuallyExclusive } from './conditions';

function findChoiceExclusivePairs(workflow: WorkflowData): Set<string> {
	const pairs = new Set<string>();
	const adj = generateForwardAdjacencyList(workflow);
	const nodeMap = buildNodeMap(workflow);

	for (const node of workflow.nodes) {
		if (node.type !== 'choice') continue;

		const children = adj[node.id] || [];
		const childRecIds = children
			.map((childId) => {
				const child = nodeMap.get(childId);
				return child ? getRecommendationId(child) : null;
			})
			.filter((id): id is number => id !== null);

		for (let i = 0; i < childRecIds.length; i++) {
			for (let j = i + 1; j < childRecIds.length; j++) {
				pairs.add(pairKey(childRecIds[i], childRecIds[j]));
			}
		}
	}

	return pairs;
}

function findDecisionExclusivePairs(workflow: WorkflowData): Set<string> {
	const pairs = new Set<string>();
	const adj = generateForwardAdjacencyList(workflow);
	const nodeMap = buildNodeMap(workflow);

	for (const node of workflow.nodes) {
		if (node.type !== 'decision') continue;

		const branches = adj[node.id] || [];
		const branchRecIds: number[][] = branches.map((branchRoot) =>
			collectReachableRecIds(branchRoot, adj, nodeMap)
		);

		for (let i = 0; i < branchRecIds.length; i++) {
			for (let j = i + 1; j < branchRecIds.length; j++) {
				for (const recA of branchRecIds[i]) {
					for (const recB of branchRecIds[j]) {
						pairs.add(pairKey(recA, recB));
					}
				}
			}
		}
	}

	return pairs;
}

function findCoOccurringPairs(
	workflow: WorkflowData,
	choiceExclusive: Set<string>,
	decisionExclusive: Set<string>
): Set<string> {
	const coOccurring = new Set<string>();
	const adj = generateForwardAdjacencyList(workflow);
	const nodeMap = buildNodeMap(workflow);

	function dfs(nodeId: string, active: ActiveState, visited: Set<string>): void {
		if (visited.has(nodeId)) return;
		visited.add(nodeId);

		const node = nodeMap.get(nodeId);
		if (!node) return;

		const recId = getRecommendationId(node);
		const actionType = getActionType(node);

		const newActive: ActiveState = {
			persistent: new Set(active.persistent),
			momentary: new Set()
		};

		if (recId !== null && node.type === 'recommendation') {
			switch (actionType) {
				case 'Start':
					newActive.persistent.add(recId);
					break;
				case 'Stop':
					newActive.persistent.delete(recId);
					break;
				case 'Give':
					newActive.momentary.add(recId);
					break;
				default:
					newActive.persistent.add(recId);
					break;
			}
		}

		const allActive = [...newActive.persistent, ...newActive.momentary];
		for (let i = 0; i < allActive.length; i++) {
			for (let j = i + 1; j < allActive.length; j++) {
				coOccurring.add(pairKey(allActive[i], allActive[j]));
			}
		}

		const children = adj[nodeId] || [];
		for (const childId of children) {
			dfs(childId, newActive, new Set(visited));
		}
	}

	const startNode = workflow.nodes.find((n) => n.type === 'start');
	if (startNode) {
		dfs(startNode.id, { persistent: new Set(), momentary: new Set() }, new Set());
	}

	// TODO: It might be that pairs are choice/decision exclusive but also can co-occur...
	for (const pair of coOccurring) {
		if (choiceExclusive.has(pair) || decisionExclusive.has(pair)) {
			coOccurring.delete(pair);
		}
	}

	return coOccurring;
}

export function analyseWorkflows(guidelines: ExpandedGuideline[]): WorkflowAnalysis {
	const guidelineIdMap = new Map<number, number>();
	const allChoiceExclusive = new Set<string>();
	const allCanCoOccur = new Set<string>();
	const allPathConditions = new Map<number, PathConditions>();
	const guidelineRecIds: number[][] = [];

	for (let gIdx = 0; gIdx < guidelines.length; gIdx++) {
		const guideline = guidelines[gIdx];
		const recIds = guideline.recommendations.map((r) => r.id);
		guidelineRecIds.push(recIds);

		for (const recId of recIds) {
			guidelineIdMap.set(recId, gIdx);
		}

		const workflow = guideline.workflow as unknown as WorkflowData | null;
		if (workflow && workflow.nodes && workflow.edges) {
			const choiceExclusive = findChoiceExclusivePairs(workflow);
			const decisionExclusive = findDecisionExclusivePairs(workflow);
			const coOccurring = findCoOccurringPairs(workflow, choiceExclusive, decisionExclusive);

			for (const pair of choiceExclusive) allChoiceExclusive.add(pair);
			for (const pair of coOccurring) allCanCoOccur.add(pair);

			const pathConditions = collectPathConditions(workflow);
			for (const [recId, conditions] of pathConditions) {
				allPathConditions.set(recId, conditions);
			}
		} else {
			for (let i = 0; i < recIds.length; i++) {
				for (let j = i + 1; j < recIds.length; j++) {
					allCanCoOccur.add(pairKey(recIds[i], recIds[j]));
				}
			}
		}
	}

	for (let gA = 0; gA < guidelineRecIds.length; gA++) {
		for (let gB = gA + 1; gB < guidelineRecIds.length; gB++) {
			for (const recA of guidelineRecIds[gA]) {
				for (const recB of guidelineRecIds[gB]) {
					const conditionsA = allPathConditions.get(recA);
					const conditionsB = allPathConditions.get(recB);

					if (conditionsA && conditionsB) {
						if (!arePathConditionsMutuallyExclusive(conditionsA, conditionsB)) {
							allCanCoOccur.add(pairKey(recA, recB));
						}
					} else {
						allCanCoOccur.add(pairKey(recA, recB));
					}
				}
			}
		}
	}

	return {
		guidelineIdMap,
		choiceExclusivePairs: allChoiceExclusive,
		canCoOccurPairs: allCanCoOccur
	};
}
