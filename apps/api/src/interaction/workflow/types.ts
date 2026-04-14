import type { ConditionGroup } from '@repo/shared-types';

export interface WorkflowAnalysis {
	guidelineIdMap: Map<number, number>;
	choiceExclusivePairs: Set<string>;
	canCoOccurPairs: Set<string>;
}

export interface PathConditions {
	conditions: ConditionGroup[];
}

export interface ActiveState {
	persistent: Set<number>;
	momentary: Set<number>;
}
