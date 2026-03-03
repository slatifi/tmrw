export const NODE_TYPES = ['start', 'recommendation', 'decision', 'choice', 'pause'] as const;
export type NodeType = (typeof NODE_TYPES)[number];

export const ACTION_TYPES = ['Start', 'Stop', 'Give'] as const;
export type ActionType = (typeof ACTION_TYPES)[number];

export interface RecommendationNodeData {
	recommendationId: number | null;
	actionType: ActionType | null;
	displayName: string;
}

export const CONDITION_TYPES = ['code_check', 'age_check'] as const;
export type ConditionType = (typeof CONDITION_TYPES)[number];

export const CONDITION_TYPE_LABELS: Record<ConditionType, string> = {
	code_check: 'Code Check',
	age_check: 'Age Check'
} as const;

export interface CodeCheckCondition {
	type: 'code_check';
	snomedCode: string;
	snomedDisplay: string;
	has: boolean;
}

export interface AgeCheckCondition {
	type: 'age_check';
	operator: 'gt' | 'lt' | 'between';
	age?: number;
	ageMin?: number;
	ageMax?: number;
}

export type Condition = CodeCheckCondition | AgeCheckCondition;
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

export function createEmptyCondition(type: ConditionType): Condition {
	switch (type) {
		case 'code_check':
			return { type: 'code_check', snomedCode: '', snomedDisplay: '', has: true };
		case 'age_check':
			return { type: 'age_check', operator: 'gt', age: undefined };
	}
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
