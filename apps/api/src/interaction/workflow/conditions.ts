import { ConditionGroup, Condition } from '@repo/shared-types';
import { Context } from 'z3-solver';
import { PathConditions, PathEdgeCondition, WorkflowIndex } from './types';
import {
	getRecommendationId,
	edgeKey,
	getEdgeConstraint,
	createBaseGuidelineCondition
} from './utils';

type Z3Bool = ReturnType<Context['Bool']['val']>;

function andAll(z3: Context, expressions: Z3Bool[]): Z3Bool {
	if (expressions.length === 0) return z3.Bool.val(true);

	let result = expressions[0];
	for (let index = 1; index < expressions.length; index++) {
		result = z3.And(result, expressions[index]!);
	}

	return result;
}

function orAll(z3: Context, expressions: Z3Bool[]): Z3Bool {
	if (expressions.length === 0) return z3.Bool.val(false);

	let result = expressions[0];
	for (let index = 1; index < expressions.length; index++) {
		result = z3.Or(result, expressions[index]!);
	}

	return result;
}

export function collectPathConditions(
	workflowIndex: WorkflowIndex,
	guidelineSnomedCode?: string | null
): Map<number, PathConditions> {
	const result = new Map<number, PathConditions>();
	const { adj, nodeMap, startNodeId } = workflowIndex;
	const currentPath: PathEdgeCondition[] = [];

	if (guidelineSnomedCode) {
		currentPath.push(createBaseGuidelineCondition(guidelineSnomedCode));
	}

	function dfs(nodeId: string): void {
		const node = nodeMap.get(nodeId);
		if (!node) return;

		const recId = getRecommendationId(node);
		if (recId !== null) {
			const existing = result.get(recId);
			if (existing) {
				existing.paths.push([...currentPath]);
			} else {
				result.set(recId, { paths: [[...currentPath]] });
			}
		}

		const children = adj[nodeId] || [];

		for (const childId of children) {
			const edge = workflowIndex.edgeMap.get(edgeKey(nodeId, childId));
			if (!edge) {
				dfs(childId);
				continue;
			}

			const isDecision = node.type === 'decision';
			const constraint = getEdgeConstraint(edge);
			let pathCondition: PathEdgeCondition | null = null;

			if (isDecision && constraint?.isDefault) {
				const siblingGroups = workflowIndex.decisionConditionGroups.get(node.id) ?? [];
				if (siblingGroups && siblingGroups.length > 0) {
					pathCondition = {
						kind: 'negated',
						groups: siblingGroups
					};
				}
			} else if (
				isDecision &&
				constraint?.conditionGroup &&
				constraint.conditionGroup.conditions.length > 0
			) {
				pathCondition = {
					kind: 'group',
					group: constraint.conditionGroup
				};
			}

			if (pathCondition) {
				currentPath.push(pathCondition);
			}

			dfs(childId);

			if (pathCondition) {
				currentPath.pop();
			}
		}
	}

	if (startNodeId) {
		dfs(startNodeId);
	}

	return result;
}

function encodeConditionToZ3(z3: Context, condition: Condition): Z3Bool {
	switch (condition.type) {
		case 'code_check': {
			const v = z3.Bool.const(`has_${condition.snomedCode}`);
			return condition.has ? v : z3.Not(v);
		}
		case 'age_check': {
			const age = z3.Int.const('patient_age');
			switch (condition.operator) {
				case 'gt':
					return age.gt(condition.age!);
				case 'lt':
					return age.lt(condition.age!);
				case 'eq':
					return z3.Eq(age, z3.Int.val(condition.age!));
				case 'ge':
					return age.ge(condition.age!);
				case 'le':
					return age.le(condition.age!);
				case 'between':
					return z3.And(age.ge(condition.ageMin!), age.le(condition.ageMax!));
				default:
					return z3.Bool.val(true);
			}
		}
		case 'numeric_check': {
			const v = z3.Real.const(`numeric_${condition.snomedCode}`);
			switch (condition.operator) {
				case 'gt':
					return v.gt(condition.value!);
				case 'lt':
					return v.lt(condition.value!);
				case 'eq':
					return z3.Eq(v, z3.Real.val(condition.value!));
				case 'ge':
					return v.ge(condition.value!);
				case 'le':
					return v.le(condition.value!);
				default:
					return z3.Bool.val(true);
			}
		}
	}
}

function encodeConditionGroupToZ3(z3: Context, group: ConditionGroup): Z3Bool {
	const encoded = group.conditions.map((c) => encodeConditionToZ3(z3, c));
	return group.operator === 'AND' ? andAll(z3, encoded) : orAll(z3, encoded);
}

function encodeEdgeConditionToZ3(z3: Context, edgeCond: PathEdgeCondition): Z3Bool {
	if (edgeCond.kind === 'group') {
		return encodeConditionGroupToZ3(z3, edgeCond.group);
	}
	const negations = edgeCond.groups.map((g) => z3.Not(encodeConditionGroupToZ3(z3, g)));
	return andAll(z3, negations);
}

function encodePathToZ3(z3: Context, path: PathEdgeCondition[]): Z3Bool {
	const encoded = path.map((ec) => encodeEdgeConditionToZ3(z3, ec));
	return andAll(z3, encoded);
}

function encodePathConditionsToZ3(z3: Context, pc: PathConditions): Z3Bool {
	return pc.paths.length === 0
		? z3.Bool.val(true)
		: orAll(
				z3,
				pc.paths.map((p) => encodePathToZ3(z3, p))
			);
}

export async function checkPathConditionsCompatible(
	z3: Context,
	conditionsA: PathConditions,
	conditionsB: PathConditions
): Promise<boolean> {
	if (conditionsA.paths.length === 0 || conditionsB.paths.length === 0) {
		return true;
	}

	const solver = new z3.Solver();
	try {
		const reachableA = encodePathConditionsToZ3(z3, conditionsA);
		const reachableB = encodePathConditionsToZ3(z3, conditionsB);
		solver.add(reachableA, reachableB);

		const result = await solver.check();
		return result === 'sat';
	} finally {
		solver.release();
	}
}
