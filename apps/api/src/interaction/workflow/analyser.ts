import { WorkflowData } from '@repo/shared-types';
import { Context } from 'z3-solver';
import {
	generateForwardAdjacencyList,
	buildNodeMap,
	getRecommendationId,
	pairKey,
	nodePairKey,
	collectReachableRecNodeIds,
	getActionType,
	mapNodeKeysToRecKeys
} from './utils';
import { ActiveState, PathConditions, WorkflowAnalysis } from './types';
import { ExpandedGuideline } from '@/cig/guideline/entities/expanded-guideline.entity';
import { collectPathConditions, checkPathConditionsCompatible } from './conditions';

export function findChoiceExclusivePairs(workflow: WorkflowData): Set<string> {
	const pairs = new Set<string>();
	const adj = generateForwardAdjacencyList(workflow);
	const nodeMap = buildNodeMap(workflow);

	for (const node of workflow.nodes) {
		if (node.type !== 'choice') continue;

		const children = adj[node.id] || [];
		const childRecNodeIds = children.filter((childId) => {
			const child = nodeMap.get(childId);
			return child ? getRecommendationId(child) !== null : false;
		});

		for (let i = 0; i < childRecNodeIds.length; i++) {
			for (let j = i + 1; j < childRecNodeIds.length; j++) {
				pairs.add(nodePairKey(childRecNodeIds[i], childRecNodeIds[j]));
			}
		}
	}

	return pairs;
}

export function findDecisionExclusivePairs(workflow: WorkflowData): Set<string> {
	const pairs = new Set<string>();
	const adj = generateForwardAdjacencyList(workflow);
	const nodeMap = buildNodeMap(workflow);

	for (const node of workflow.nodes) {
		if (node.type !== 'decision') continue;

		const branches = adj[node.id] || [];
		const branchNodeIds: string[][] = branches.map((branchRoot) =>
			collectReachableRecNodeIds(branchRoot, adj, nodeMap)
		);

		for (let i = 0; i < branchNodeIds.length; i++) {
			for (let j = i + 1; j < branchNodeIds.length; j++) {
				for (const nodeA of branchNodeIds[i]) {
					for (const nodeB of branchNodeIds[j]) {
						if (branchNodeIds[i].includes(nodeB) || branchNodeIds[j].includes(nodeA)) {
							continue;
						}
						pairs.add(nodePairKey(nodeA, nodeB));
					}
				}
			}
		}
	}

	return pairs;
}

export function findCoOccurringPairs(
	workflow: WorkflowData,
	choiceExclusive: Set<string>,
	decisionExclusive: Set<string>
): Set<string> {
	const coOccurringNodes = new Set<string>();
	const adj = generateForwardAdjacencyList(workflow);
	const nodeMap = buildNodeMap(workflow);

	// in hindsight, not sure closures were the best choice lol
	function dfs(nodeId: string, active: ActiveState, visited: Set<string>): void {
		if (visited.has(nodeId)) return;
		visited.add(nodeId);

		const node = nodeMap.get(nodeId);
		if (!node) return;

		const recId = getRecommendationId(node);
		const actionType = getActionType(node);

		const newActive: ActiveState = {
			persistent: new Map(active.persistent),
			momentary: new Map()
		};

		if (recId !== null && node.type === 'recommendation') {
			switch (actionType) {
				case 'Start':
					newActive.persistent.set(recId, nodeId);
					break;
				case 'Stop':
					newActive.persistent.delete(recId);
					break;
				case 'Give':
					newActive.momentary.set(recId, nodeId);
					break;
				default:
					break;
			}
		}

		const allActive = [...newActive.persistent.entries(), ...newActive.momentary.entries()];
		for (let i = 0; i < allActive.length; i++) {
			for (let j = i + 1; j < allActive.length; j++) {
				if (allActive[i][0] === allActive[j][0]) continue;
				coOccurringNodes.add(nodePairKey(allActive[i][1], allActive[j][1]));
			}
		}

		const children = adj[nodeId] || [];
		for (const childId of children) {
			dfs(childId, newActive, new Set(visited));
		}
	}

	const startNode = workflow.nodes.find((n) => n.type === 'start');
	if (startNode) {
		dfs(startNode.id, { persistent: new Map(), momentary: new Map() }, new Set());
	}

	for (const pair of coOccurringNodes) {
		if (choiceExclusive.has(pair) || decisionExclusive.has(pair)) {
			coOccurringNodes.delete(pair);
		}
	}

	return mapNodeKeysToRecKeys(coOccurringNodes, nodeMap);
}

export async function analyseWorkflows(
	guidelines: ExpandedGuideline[],
	z3: Context
): Promise<WorkflowAnalysis> {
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
		if (workflow && workflow.nodes && workflow.edges && workflow.nodes.length > 1) {
			const choiceExclusiveNodes = findChoiceExclusivePairs(workflow);
			const decisionExclusiveNodes = findDecisionExclusivePairs(workflow);
			const coOccurring = findCoOccurringPairs(
				workflow,
				choiceExclusiveNodes,
				decisionExclusiveNodes
			);

			const nodeMap = buildNodeMap(workflow);
			const choiceExclusive = mapNodeKeysToRecKeys(choiceExclusiveNodes, nodeMap);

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
						const compatible = await checkPathConditionsCompatible(z3, conditionsA, conditionsB);
						if (compatible) {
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
