import type { ConditionGroup } from '@repo/shared-types';

export interface WorkflowAnalysis {
	guidelineIdMap: Map<number, number>;
	choiceExclusivePairs: Set<string>;
	canCoOccurPairs: Set<string>;
}

// if a default edge, 'negated' is used as sibling conditions aren't met
export type PathEdgeCondition =
	| { kind: 'group'; group: ConditionGroup }
	| { kind: 'negated'; groups: ConditionGroup[] };

// list of possible paths to reach a rec, each path is a conjunct on conditions
export interface PathConditions {
	paths: PathEdgeCondition[][];
}

export interface ActiveState {
	persistent: Map<number, string>; // rec id -> node id
	momentary: Map<number, string>;
}
