export const NODE_TYPES = [
	'start',
	'recommendation',
	'decision',
	'choice',
	'pause',
	'stop'
] as const;
export type NodeType = (typeof NODE_TYPES)[number];

export const ACTION_TYPES = ['Start', 'Stop', 'Give'] as const;
export type ActionType = (typeof ACTION_TYPES)[number];

export interface RecommendationNodeData {
	recommendationId: number | null;
	actionType: ActionType | null;
	displayName: string;
}

export const CONDITION_TYPES = ['code_check', 'age_check', 'numeric_check'] as const;
export type ConditionType = (typeof CONDITION_TYPES)[number];

export const CONDITION_TYPE_LABELS: Record<ConditionType, string> = {
	code_check: 'Code Check',
	age_check: 'Age Check',
	numeric_check: 'Numeric Check'
} as const;

export interface CodeCheckCondition {
	type: 'code_check';
	snomedCode: string;
	snomedDisplay: string;
	has: boolean;
}

export interface AgeCheckCondition {
	type: 'age_check';
	operator: 'gt' | 'lt' | 'eq' | 'ge' | 'le' | 'between';
	age?: number;
	ageMin?: number;
	ageMax?: number;
}

export interface NumericCheckCondition {
	type: 'numeric_check';
	snomedCode: string;
	snomedDisplay: string;
	operator: 'gt' | 'lt' | 'eq' | 'ge' | 'le';
	value?: number;
}

export type Condition = CodeCheckCondition | AgeCheckCondition | NumericCheckCondition;
export type GroupOperator = 'AND' | 'OR';

export interface ConditionGroup {
	operator: GroupOperator;
	conditions: Condition[];
}

export interface EdgeConstraint {
	isDefault: boolean;
	conditionGroup?: ConditionGroup;
}

export interface DecisionEdgeData {
	constraint: EdgeConstraint;
	[key: string]: unknown;
}

export interface WorkflowNodePosition {
	x: number;
	y: number;
}

export interface WorkflowNode {
	id: string;
	type: NodeType;
	position: WorkflowNodePosition;
	data: Record<string, unknown>;
}

export interface WorkflowEdge {
	id: string;
	source: string;
	target: string;
	data?: Record<string, unknown>;
}

export interface WorkflowData {
	nodes: WorkflowNode[];
	edges: WorkflowEdge[];
}

export const DEFAULT_WORKFLOW: WorkflowData = {
	nodes: [
		{
			id: '1',
			type: 'start',
			position: { x: 0, y: 0 },
			data: {}
		}
	],
	edges: []
};

// not really types, but oh well

export function createEmptyCondition(type: ConditionType): Condition {
	switch (type) {
		case 'code_check':
			return { type: 'code_check', snomedCode: '', snomedDisplay: '', has: true };
		case 'age_check':
			return { type: 'age_check', operator: 'gt', age: undefined };
		case 'numeric_check':
			return {
				type: 'numeric_check',
				snomedCode: '',
				snomedDisplay: '',
				operator: 'gt',
				value: undefined
			};
	}
}

function conditionToLabel(condition: Condition): string {
	switch (condition.type) {
		case 'code_check': {
			const name = condition.snomedDisplay || condition.snomedCode;
			return condition.has ? `has '${name}'` : `doesn't have '${name}'`;
		}
		case 'age_check': {
			const opMap: Record<AgeCheckCondition['operator'], string> = {
				between: 'between',
				gt: '>',
				lt: '<',
				eq: '=',
				ge: '>=',
				le: '<='
			};
			const op = opMap[condition.operator];

			switch (op) {
				case 'between':
					return `age ${condition.ageMin ?? '?'}-${condition.ageMax ?? '?'}`;
				default:
					return `age ${opMap[condition.operator]} ${condition.age ?? '?'}`;
			}
		}
		case 'numeric_check': {
			const name = condition.snomedDisplay || condition.snomedCode;
			const opMap: Record<NumericCheckCondition['operator'], string> = {
				gt: '>',
				lt: '<',
				eq: '=',
				ge: '>=',
				le: '<='
			};
			return `${name} ${opMap[condition.operator]} ${condition.value ?? '?'}`;
		}
	}
}

function conditionGroupToLabel(group: ConditionGroup): string {
	if (group.conditions.length === 0) return '';
	if (group.conditions.length === 1) return conditionToLabel(group.conditions[0]);

	const separator = ` ${group.operator} `;
	return group.conditions.map(conditionToLabel).join(separator);
}

export function constraintToLabel(constraint: EdgeConstraint): string {
	if (constraint.isDefault) return '(default)';
	if (!constraint.conditionGroup || constraint.conditionGroup.conditions.length === 0) return '';
	return conditionGroupToLabel(constraint.conditionGroup);
}
