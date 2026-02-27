export const ACTION_TYPES = ['Start', 'Stop', 'Give'] as const;
export type ActionType = (typeof ACTION_TYPES)[number];

export interface RecommendationNodeData {
	recommendationId: number | null;
	actionType: ActionType | null;
	displayName: string;
	validationError?: string | null;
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
	ageMin?: number; // for between only
	ageMax?: number; // ''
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
