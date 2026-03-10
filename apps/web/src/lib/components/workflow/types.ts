export {
	ACTION_TYPES,
	CONDITION_TYPES,
	CONDITION_TYPE_LABELS,
	createEmptyCondition,
	type ActionType,
	type ConditionType,
	type Condition,
	type CodeCheckCondition,
	type AgeCheckCondition,
	type NumericCheckCondition,
	type GroupOperator,
	type ConditionGroup,
	type EdgeConstraint,
	type DecisionEdgeData
} from '@repo/shared-types';

import type { RecommendationNodeData as BaseRecommendationNodeData } from '@repo/shared-types';

export interface RecommendationNodeData extends BaseRecommendationNodeData {
	validationError?: string | null;
}
