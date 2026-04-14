import {
	WorkflowData,
	ConditionGroup,
	Condition,
	AgeCheckCondition,
	NumericCheckCondition
} from '@repo/shared-types';
import { PathConditions } from './types';
import {
	generateForwardAdjacencyList,
	buildNodeMap,
	getRecommendationId,
	getEdgeBetween,
	getEdgeConditionGroup
} from './utils';

export function collectPathConditions(workflow: WorkflowData): Map<number, PathConditions> {
	const result = new Map<number, PathConditions>();
	const adj = generateForwardAdjacencyList(workflow);
	const nodeMap = buildNodeMap(workflow);

	function dfs(nodeId: string, conditions: ConditionGroup[]): void {
		const node = nodeMap.get(nodeId);
		if (!node) return;

		const recId = getRecommendationId(node);
		if (recId !== null) {
			const existing = result.get(recId);
			if (existing) {
				existing.conditions.push(...conditions);
			} else {
				result.set(recId, { conditions: [...conditions] });
			}
		}

		const children = adj[nodeId] || [];
		for (const childId of children) {
			const edge = getEdgeBetween(workflow, nodeId, childId);
			const conditionGroup = edge ? getEdgeConditionGroup(edge) : undefined;

			if (conditionGroup && conditionGroup.conditions.length > 0) {
				dfs(childId, [...conditions, conditionGroup]);
			} else {
				dfs(childId, conditions);
			}
		}
	}

	const startNode = workflow.nodes.find((n) => n.type === 'start');
	if (startNode) {
		dfs(startNode.id, []);
	}

	return result;
}

function areConditionsMutuallyExclusive(a: Condition, b: Condition): boolean {
	if (a.type !== b.type) return false;

	switch (a.type) {
		case 'code_check': {
			const bCode = b as typeof a;
			return a.snomedCode === bCode.snomedCode && a.has !== bCode.has;
		}
		case 'age_check': {
			const bAge = b as typeof a;
			return areAgeChecksMutuallyExclusive(a, bAge);
		}
		case 'numeric_check': {
			const bNum = b as typeof a;
			if (a.snomedCode !== bNum.snomedCode) return false;
			return areNumericChecksMutuallyExclusive(a, bNum);
		}
	}
}

function areAgeChecksMutuallyExclusive(a: AgeCheckCondition, b: AgeCheckCondition): boolean {
	const rangeA = ageCheckToRange(a);
	const rangeB = ageCheckToRange(b);
	if (!rangeA || !rangeB) return false;
	return rangeA.max < rangeB.min || rangeB.max < rangeA.min;
}

function ageCheckToRange(check: AgeCheckCondition): { min: number; max: number } | null {
	switch (check.operator) {
		case 'gt':
			return check.age !== undefined ? { min: check.age + 1, max: Infinity } : null;
		case 'lt':
			return check.age !== undefined ? { min: -Infinity, max: check.age - 1 } : null;
		case 'eq':
			return check.age !== undefined ? { min: check.age, max: check.age } : null;
		case 'between':
			return check.ageMin !== undefined && check.ageMax !== undefined
				? { min: check.ageMin, max: check.ageMax }
				: null;
		default:
			return null;
	}
}

function areNumericChecksMutuallyExclusive(
	a: NumericCheckCondition,
	b: NumericCheckCondition
): boolean {
	const rangeA = numericCheckToRange(a);
	const rangeB = numericCheckToRange(b);
	if (!rangeA || !rangeB) return false;
	return rangeA.max < rangeB.min || rangeB.max < rangeA.min;
}

function numericCheckToRange(check: NumericCheckCondition): { min: number; max: number } | null {
	if (check.value === undefined) return null;

	switch (check.operator) {
		case 'gt':
			return { min: check.value + 1, max: Infinity };
		case 'lt':
			return { min: -Infinity, max: check.value - 1 };
		case 'eq':
			return { min: check.value, max: check.value };
		default:
			return null;
	}
}

function areConditionGroupsMutuallyExclusive(a: ConditionGroup, b: ConditionGroup): boolean {
	if (a.conditions.length === 0 || b.conditions.length === 0) return false;

	if (a.operator === 'AND' && b.operator === 'AND') {
		for (const condA of a.conditions) {
			for (const condB of b.conditions) {
				if (areConditionsMutuallyExclusive(condA, condB)) return true;
			}
		}
		return false;
	}

	if (a.operator === 'OR' && b.operator === 'OR') {
		for (const condA of a.conditions) {
			for (const condB of b.conditions) {
				if (!areConditionsMutuallyExclusive(condA, condB)) return false;
			}
		}
		return true;
	}

	const [andGroup, orGroup] = a.operator === 'AND' ? [a, b] : [b, a];
	for (const andCond of andGroup.conditions) {
		let exclusiveWithAll = true;
		for (const orCond of orGroup.conditions) {
			if (!areConditionsMutuallyExclusive(andCond, orCond)) {
				exclusiveWithAll = false;
				break;
			}
		}
		if (exclusiveWithAll) return true;
	}

	return false;
}

export function arePathConditionsMutuallyExclusive(
	conditionsA: PathConditions,
	conditionsB: PathConditions
): boolean {
	if (conditionsA.conditions.length === 0 || conditionsB.conditions.length === 0) {
		return false;
	}

	for (const groupA of conditionsA.conditions) {
		for (const groupB of conditionsB.conditions) {
			if (areConditionGroupsMutuallyExclusive(groupA, groupB)) return true;
		}
	}

	return false;
}
