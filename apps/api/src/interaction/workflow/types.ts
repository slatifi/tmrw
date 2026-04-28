import type { ConditionGroup, WorkflowEdge, WorkflowNode } from '@repo/shared-types';

export interface WorkflowAnalysis {
	guidelineIdMap: Map<number, number>;
	choiceExclusivePairs: Set<string>;
	canCoOccurPairs: Set<string>;
}

export interface WorkflowIndex {
	adj: Record<string, string[]>;
	nodeMap: Map<string, WorkflowNode>;
	edgeMap: Map<string, WorkflowEdge>;
	startNodeId: string | null;
	decisionConditionGroups: Map<string, ConditionGroup[]>;
}

// if a default edge, 'negated' is used as sibling conditions aren't met
export type PathEdgeCondition =
	| { kind: 'group'; group: ConditionGroup }
	| { kind: 'negated'; groups: ConditionGroup[] };

// list of possible paths to reach a rec, each path is a conjunct on conditions
export interface PathConditions {
	paths: PathEdgeCondition[][];
}
