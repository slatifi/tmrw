import { WorkflowData } from '@repo/shared-types';
import { Context } from 'z3-solver';
import {
	buildWorkflowIndex,
	getRecommendationId,
	pairKey,
	nodePairKey,
	getActionType,
	mapNodeKeysToRecKeys,
	setDifference
} from './utils';
import { PathConditions, WorkflowAnalysis, WorkflowIndex } from './types';
import { ExpandedGuideline } from '@/cig/guideline/entities/expanded-guideline.entity';
import { collectPathConditions, checkPathConditionsCompatible } from './conditions';

export function findChoiceExclusivePairs(index: WorkflowIndex): Set<string> {
	const pairs = new Set<string>();
	const { adj, nodeMap } = index;

	for (const node of nodeMap.values()) {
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

export function findDecisionExclusivePairs(index: WorkflowIndex): Set<string> {
	const pairs = new Set<string>();
	const { adj, nodeMap } = index;
	const reachableRecCache = new Map<string, Set<string>>();

	function getReachableRecSet(nodeId: string): Set<string> {
		const cached = reachableRecCache.get(nodeId);
		if (cached) {
			return cached;
		}

		const node = nodeMap.get(nodeId);
		const reachable = new Set<string>();
		if (node && getRecommendationId(node) !== null) {
			reachable.add(nodeId);
		}

		for (const childId of adj[nodeId] || []) {
			for (const recNodeId of getReachableRecSet(childId)) {
				reachable.add(recNodeId);
			}
		}

		reachableRecCache.set(nodeId, reachable);
		return reachable;
	}

	for (const node of nodeMap.values()) {
		if (node.type !== 'decision') continue;

		const branches = adj[node.id] || [];
		const branchNodeSets = branches.map((branchRoot) => getReachableRecSet(branchRoot));

		for (let i = 0; i < branchNodeSets.length; i++) {
			for (let j = i + 1; j < branchNodeSets.length; j++) {
				const onlyI = setDifference(branchNodeSets[i], branchNodeSets[j]);
				const onlyJ = setDifference(branchNodeSets[j], branchNodeSets[i]);

				for (const nodeA of onlyI) {
					for (const nodeB of onlyJ) {
						pairs.add(nodePairKey(nodeA, nodeB));
					}
				}
			}
		}
	}

	return pairs;
}

export function findCoOccurringPairs(
	index: WorkflowIndex,
	choiceExclusive: Set<string>,
	decisionExclusive: Set<string>
): Set<string> {
	const coOccurringNodes = new Set<string>();
	const { adj, nodeMap, startNodeId } = index;
	const persistent = new Map<number, string>();

	function emitPairsFor(recId: number, nodeId: string): void {
		for (const [activeRecId, activeNodeId] of persistent) {
			if (activeRecId === recId) continue;
			coOccurringNodes.add(nodePairKey(activeNodeId, nodeId));
		}
	}

	function dfs(nodeId: string, visited: Set<string>): void {
		if (visited.has(nodeId)) return;
		visited.add(nodeId);

		const node = nodeMap.get(nodeId);
		if (!node) {
			visited.delete(nodeId);
			return;
		}

		const recId = getRecommendationId(node);
		const actionType = getActionType(node);
		let previousPersisted = false;
		let previousPersistentNodeId: string | undefined;

		if (recId !== null && node.type === 'recommendation') {
			switch (actionType) {
				case 'Start':
					emitPairsFor(recId, nodeId);
					previousPersisted = persistent.has(recId);
					previousPersistentNodeId = persistent.get(recId);
					persistent.set(recId, nodeId);
					break;
				case 'Stop':
					previousPersisted = persistent.has(recId);
					previousPersistentNodeId = persistent.get(recId);
					persistent.delete(recId);
					break;
				case 'Give':
					emitPairsFor(recId, nodeId);
					break;
				default:
					break;
			}
		}

		for (const childId of adj[nodeId] || []) {
			dfs(childId, visited);
		}

		if (recId !== null && node.type === 'recommendation') {
			switch (actionType) {
				case 'Start':
				case 'Stop':
					if (previousPersisted && previousPersistentNodeId !== undefined) {
						persistent.set(recId, previousPersistentNodeId);
					} else {
						persistent.delete(recId);
					}
					break;
				default:
					break;
			}
		}

		visited.delete(nodeId);
	}

	if (startNodeId) {
		dfs(startNodeId, new Set());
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
	const compatibilityCache = new Map<string, boolean>();

	for (let gIdx = 0; gIdx < guidelines.length; gIdx++) {
		const guideline = guidelines[gIdx];
		const recIds = guideline.recommendations.map((r) => r.id);
		guidelineRecIds.push(recIds);

		for (const recId of recIds) {
			guidelineIdMap.set(recId, gIdx);
		}

		const workflow = guideline.workflow as unknown as WorkflowData | null;
		if (workflow && workflow.nodes && workflow.edges && workflow.nodes.length > 1) {
			const workflowIndex = buildWorkflowIndex(workflow);
			const choiceExclusiveNodes = findChoiceExclusivePairs(workflowIndex);
			const decisionExclusiveNodes = findDecisionExclusivePairs(workflowIndex);
			const coOccurring = findCoOccurringPairs(
				workflowIndex,
				choiceExclusiveNodes,
				decisionExclusiveNodes
			);

			const choiceExclusive = mapNodeKeysToRecKeys(choiceExclusiveNodes, workflowIndex.nodeMap);

			for (const pair of choiceExclusive) allChoiceExclusive.add(pair);
			for (const pair of coOccurring) allCanCoOccur.add(pair);

			const pathConditions = collectPathConditions(workflowIndex);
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
						const cacheKey = pairKey(recA, recB);
						let compatible = compatibilityCache.get(cacheKey);
						if (compatible === undefined) {
							compatible = await checkPathConditionsCompatible(z3, conditionsA, conditionsB);
							compatibilityCache.set(cacheKey, compatible);
						}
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
