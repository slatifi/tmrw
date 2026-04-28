import { WorkflowData, WorkflowNode, WorkflowEdge } from '@repo/shared-types';
import {
	findChoiceExclusivePairs,
	findDecisionExclusivePairs,
	findCoOccurringPairs,
	analyseWorkflows
} from './analyser';
import { buildWorkflowIndex, pairKey, nodePairKey } from './utils';
import { ExpandedGuideline } from '@/cig/guideline/entities/expanded-guideline.entity';
import { Context, init } from 'z3-solver';

// ---------------------------------------------------------------------------
// Helpers to build workflow fixtures
// ---------------------------------------------------------------------------

function node(
	id: string,
	type: WorkflowNode['type'],
	data: Record<string, unknown> = {}
): WorkflowNode {
	return { id, type, position: { x: 0, y: 0 }, data };
}

function recNode(
	id: string,
	recommendationId: number,
	actionType: 'Start' | 'Stop' | 'Give' | null = 'Start'
): WorkflowNode {
	return node(id, 'recommendation', {
		recommendationId,
		actionType,
		displayName: `Rec ${recommendationId}`
	});
}

function edge(
	id: string,
	source: string,
	target: string,
	data?: Record<string, unknown>
): WorkflowEdge {
	return { id, source, target, data };
}

function conditionEdge(
	id: string,
	source: string,
	target: string,
	conditionGroup: { operator: 'AND' | 'OR'; conditions: unknown[] },
	isDefault = false
): WorkflowEdge {
	return edge(id, source, target, {
		constraint: { isDefault, conditionGroup }
	});
}

function defaultEdge(id: string, source: string, target: string): WorkflowEdge {
	return edge(id, source, target, {
		constraint: { isDefault: true }
	});
}

function guideline(
	id: number,
	recIds: number[],
	workflow: WorkflowData | null = null
): ExpandedGuideline {
	return {
		id,
		title: `Guideline ${id}`,
		description: null,
		createdAt: new Date(),
		updatedAt: new Date(),
		public: false,
		userId: 'user-1',
		workflow: workflow as unknown as ExpandedGuideline['workflow'],
		recommendations: recIds.map((recId) => ({
			id: recId,
			action: `Action ${recId}`,
			actionPrefix: 'Take',
			strength: 'SHOULD' as const,
			guidelineId: id,
			createdAt: new Date(),
			updatedAt: new Date(),
			contributions: []
		}))
	} as ExpandedGuideline;
}

// ---------------------------------------------------------------------------
// findChoiceExclusivePairs (returns node-ID pairs)
// ---------------------------------------------------------------------------

describe('findChoiceExclusivePairs', () => {
	it('should return empty set when no choice nodes exist', () => {
		const workflow: WorkflowData = {
			nodes: [node('s', 'start'), recNode('r1', 1), recNode('r2', 2)],
			edges: [edge('e1', 's', 'r1'), edge('e2', 'r1', 'r2')]
		};
		const result = findChoiceExclusivePairs(buildWorkflowIndex(workflow));
		expect(result.size).toBe(0);
	});

	it('should identify pairs under a choice node as exclusive', () => {
		const workflow: WorkflowData = {
			nodes: [
				node('s', 'start'),
				node('c1', 'choice'),
				recNode('r1', 10),
				recNode('r2', 20),
				recNode('r3', 30)
			],
			edges: [
				edge('e0', 's', 'c1'),
				edge('e1', 'c1', 'r1'),
				edge('e2', 'c1', 'r2'),
				edge('e3', 'c1', 'r3')
			]
		};
		const result = findChoiceExclusivePairs(buildWorkflowIndex(workflow));
		expect(result.has(nodePairKey('r1', 'r2'))).toBe(true);
		expect(result.has(nodePairKey('r1', 'r3'))).toBe(true);
		expect(result.has(nodePairKey('r2', 'r3'))).toBe(true);
		expect(result.size).toBe(3);
	});

	it('should only match direct children of choice, not deeper descendants', () => {
		// choice -> decision -> rec (not a direct child)
		const workflow: WorkflowData = {
			nodes: [
				node('s', 'start'),
				node('c1', 'choice'),
				recNode('r1', 10),
				node('d1', 'decision'),
				recNode('r2', 20)
			],
			edges: [
				edge('e0', 's', 'c1'),
				edge('e1', 'c1', 'r1'),
				edge('e2', 'c1', 'd1'),
				edge('e3', 'd1', 'r2')
			]
		};
		const result = findChoiceExclusivePairs(buildWorkflowIndex(workflow));
		// Only r1 is a direct rec child of choice; d1 is a decision, not a rec
		expect(result.size).toBe(0);
	});

	it('should handle multiple choice nodes independently', () => {
		const workflow: WorkflowData = {
			nodes: [
				node('s', 'start'),
				node('c1', 'choice'),
				recNode('r1', 10),
				recNode('r2', 20),
				node('c2', 'choice'),
				recNode('r3', 30),
				recNode('r4', 40)
			],
			edges: [
				edge('e0', 's', 'c1'),
				edge('e1', 'c1', 'r1'),
				edge('e2', 'c1', 'r2'),
				edge('e3', 'r1', 'c2'),
				edge('e4', 'c2', 'r3'),
				edge('e5', 'c2', 'r4')
			]
		};
		const result = findChoiceExclusivePairs(buildWorkflowIndex(workflow));
		expect(result.has(nodePairKey('r1', 'r2'))).toBe(true);
		expect(result.has(nodePairKey('r3', 'r4'))).toBe(true);
		// Cross-choice pairs should not be present
		expect(result.has(nodePairKey('r1', 'r3'))).toBe(false);
		expect(result.size).toBe(2);
	});
});

// ---------------------------------------------------------------------------
// findDecisionExclusivePairs (returns node-ID pairs)
// ---------------------------------------------------------------------------

describe('findDecisionExclusivePairs', () => {
	it('should return empty set when no decision nodes exist', () => {
		const workflow: WorkflowData = {
			nodes: [node('s', 'start'), recNode('r1', 1)],
			edges: [edge('e1', 's', 'r1')]
		};
		const result = findDecisionExclusivePairs(buildWorkflowIndex(workflow));
		expect(result.size).toBe(0);
	});

	it('should identify recs in different decision branches as exclusive', () => {
		const workflow: WorkflowData = {
			nodes: [node('s', 'start'), node('d1', 'decision'), recNode('r1', 10), recNode('r2', 20)],
			edges: [edge('e0', 's', 'd1'), edge('e1', 'd1', 'r1'), edge('e2', 'd1', 'r2')]
		};
		const result = findDecisionExclusivePairs(buildWorkflowIndex(workflow));
		expect(result.has(nodePairKey('r1', 'r2'))).toBe(true);
		expect(result.size).toBe(1);
	});

	it('should find deep reachable recs across decision branches', () => {
		// decision -> branch1 -> rec10 -> rec11
		// decision -> branch2 -> rec20
		const workflow: WorkflowData = {
			nodes: [
				node('s', 'start'),
				node('d1', 'decision'),
				recNode('r1', 10),
				recNode('r1b', 11),
				recNode('r2', 20)
			],
			edges: [
				edge('e0', 's', 'd1'),
				edge('e1', 'd1', 'r1'),
				edge('e2', 'r1', 'r1b'),
				edge('e3', 'd1', 'r2')
			]
		};
		const result = findDecisionExclusivePairs(buildWorkflowIndex(workflow));
		expect(result.has(nodePairKey('r1', 'r2'))).toBe(true);
		expect(result.has(nodePairKey('r1b', 'r2'))).toBe(true);
		// r1 and r1b are in the same branch — not exclusive
		expect(result.has(nodePairKey('r1', 'r1b'))).toBe(false);
		expect(result.size).toBe(2);
	});

	it('should handle a decision with three branches', () => {
		const workflow: WorkflowData = {
			nodes: [
				node('s', 'start'),
				node('d1', 'decision'),
				recNode('r1', 10),
				recNode('r2', 20),
				recNode('r3', 30)
			],
			edges: [
				edge('e0', 's', 'd1'),
				edge('e1', 'd1', 'r1'),
				edge('e2', 'd1', 'r2'),
				edge('e3', 'd1', 'r3')
			]
		};
		const result = findDecisionExclusivePairs(buildWorkflowIndex(workflow));
		expect(result.has(nodePairKey('r1', 'r2'))).toBe(true);
		expect(result.has(nodePairKey('r1', 'r3'))).toBe(true);
		expect(result.has(nodePairKey('r2', 'r3'))).toBe(true);
		expect(result.size).toBe(3);
	});

	it('should not mark nodes as exclusive once branches merge back together', () => {
		//          -> rec10 \
		// decision           -> rec30
		//	        -> rec20 /
		const workflow: WorkflowData = {
			nodes: [
				node('s', 'start'),
				node('d1', 'decision'),
				recNode('r1', 10),
				recNode('r2', 20),
				recNode('r3', 30)
			],
			edges: [
				edge('e0', 's', 'd1'),
				edge('e1', 'd1', 'r1'),
				edge('e2', 'd1', 'r2'),
				edge('e3', 'r1', 'r3'),
				edge('e4', 'r2', 'r3')
			]
		};
		const result = findDecisionExclusivePairs(buildWorkflowIndex(workflow));
		// r1 and r2 are exclusive (different branches)
		expect(result.has(nodePairKey('r1', 'r2'))).toBe(true);
		expect(result.has(nodePairKey('r1', 'r3'))).toBe(false);
		expect(result.has(nodePairKey('r2', 'r3'))).toBe(false);
	});
});

// ---------------------------------------------------------------------------
// findCoOccurringPairs (takes node-ID exclusive sets, returns rec-ID pairs)
// ---------------------------------------------------------------------------

describe('findCoOccurringPairs', () => {
	it('should find co-occurring pairs on a sequential path', () => {
		const workflow: WorkflowData = {
			nodes: [node('s', 'start'), recNode('r1', 10, 'Start'), recNode('r2', 20, 'Start')],
			edges: [edge('e1', 's', 'r1'), edge('e2', 'r1', 'r2')]
		};
		const result = findCoOccurringPairs(buildWorkflowIndex(workflow), new Set(), new Set());
		expect(result.has(pairKey(10, 20))).toBe(true);
	});

	it('should not co-occur when Stop removes a rec before the next', () => {
		// start -> Start(10) -> Stop(10) -> Start(20)
		// At the Start(20) node, rec 10 has been stopped — only rec 20 is active
		const workflow: WorkflowData = {
			nodes: [
				node('s', 'start'),
				recNode('r1', 10, 'Start'),
				recNode('r1stop', 10, 'Stop'),
				recNode('r2', 20, 'Start')
			],
			edges: [edge('e1', 's', 'r1'), edge('e2', 'r1', 'r1stop'), edge('e3', 'r1stop', 'r2')]
		};
		const result = findCoOccurringPairs(buildWorkflowIndex(workflow), new Set(), new Set());
		expect(result.has(pairKey(10, 20))).toBe(false);
	});

	it('should treat Give as momentary (only active at that node)', () => {
		// start -> Start(10) -> Give(20) -> Start(30)
		// At Give(20) node: 10 persistent + 20 momentary => 10,20 co-occur
		// At Start(30) node: 10 persistent + 30 persistent => 10,30 co-occur
		// But 20 is NOT active at Start(30) because Give is momentary
		const workflow: WorkflowData = {
			nodes: [
				node('s', 'start'),
				recNode('r1', 10, 'Start'),
				recNode('r2', 20, 'Give'),
				recNode('r3', 30, 'Start')
			],
			edges: [edge('e1', 's', 'r1'), edge('e2', 'r1', 'r2'), edge('e3', 'r2', 'r3')]
		};
		const result = findCoOccurringPairs(buildWorkflowIndex(workflow), new Set(), new Set());
		expect(result.has(pairKey(10, 20))).toBe(true);
		expect(result.has(pairKey(10, 30))).toBe(true);
		expect(result.has(pairKey(20, 30))).toBe(false);
	});

	it('should remove pairs that are choice-exclusive (node-ID based)', () => {
		const workflow: WorkflowData = {
			nodes: [node('s', 'start'), recNode('r1', 10, 'Start'), recNode('r2', 20, 'Start')],
			edges: [edge('e1', 's', 'r1'), edge('e2', 'r1', 'r2')]
		};
		// Pass node-ID pair as the exclusive set
		const choiceExclusive = new Set([nodePairKey('r1', 'r2')]);
		const result = findCoOccurringPairs(buildWorkflowIndex(workflow), choiceExclusive, new Set());
		expect(result.has(pairKey(10, 20))).toBe(false);
	});

	it('should remove pairs that are decision-exclusive (node-ID based)', () => {
		const workflow: WorkflowData = {
			nodes: [node('s', 'start'), recNode('r1', 10, 'Start'), recNode('r2', 20, 'Start')],
			edges: [edge('e1', 's', 'r1'), edge('e2', 'r1', 'r2')]
		};
		// Pass node-ID pair as the exclusive set
		const decisionExclusive = new Set([nodePairKey('r1', 'r2')]);
		const result = findCoOccurringPairs(buildWorkflowIndex(workflow), new Set(), decisionExclusive);
		expect(result.has(pairKey(10, 20))).toBe(false);
	});

	it('should handle branching paths and find co-occurrence on each branch', () => {
		// start -> Start(10) -> decision -> Start(20)
		//                               -> Start(30)
		// On branch1: 10 + 20 co-occur
		// On branch2: 10 + 30 co-occur
		// 20 and 30 do NOT co-occur (different branches, never simultaneously active)
		const workflow: WorkflowData = {
			nodes: [
				node('s', 'start'),
				recNode('r1', 10, 'Start'),
				node('d1', 'decision'),
				recNode('r2', 20, 'Start'),
				recNode('r3', 30, 'Start')
			],
			edges: [
				edge('e1', 's', 'r1'),
				edge('e2', 'r1', 'd1'),
				edge('e3', 'd1', 'r2'),
				edge('e4', 'd1', 'r3')
			]
		};
		// Decision-exclusive node pair for r2,r3
		const decisionExclusive = new Set([nodePairKey('r2', 'r3')]);
		const result = findCoOccurringPairs(buildWorkflowIndex(workflow), new Set(), decisionExclusive);
		expect(result.has(pairKey(10, 20))).toBe(true);
		expect(result.has(pairKey(10, 30))).toBe(true);
		expect(result.has(pairKey(20, 30))).toBe(false);
	});

	it('should include pairs that are both choice-exclusive but also co-occurring on a different path', () => {
		// choice -> rec10 (r1)
		//	      -> rec20 (r2) -> rec10 (r3)
		// r1 and r2 are choice-exclusive (both direct children of choice)
		// But r2 and r3 co-occur on the second branch (r2 starts rec20, r3 starts rec10)
		// After mapping to rec IDs: pair (10,20) should be in co-occurring
		const workflow: WorkflowData = {
			nodes: [
				node('s', 'start'),
				node('c1', 'choice'),
				recNode('r1', 10),
				recNode('r2', 20),
				recNode('r3', 10)
			],
			edges: [
				edge('e0', 's', 'c1'),
				edge('e1', 'c1', 'r1'),
				edge('e2', 'c1', 'r2'),
				edge('e3', 'r2', 'r3')
			]
		};
		// Choice-exclusive is between nodes r1 and r2 (not r3)
		const choiceExclusive = new Set([nodePairKey('r1', 'r2')]);
		const result = findCoOccurringPairs(buildWorkflowIndex(workflow), choiceExclusive, new Set());
		// The co-occurring node pair (r2, r3) maps to rec-ID pair (10, 20)
		expect(result.has(pairKey(10, 20))).toBe(true);
	});
});

// ---------------------------------------------------------------------------
// analyseWorkflows (integration, requires Z3)
// ---------------------------------------------------------------------------

describe('analyseWorkflows', () => {
	let z3: Context;
	let cleanup: () => void;

	beforeAll(async () => {
		const z3Init = await init();
		z3 = z3Init.Context('main');
		cleanup = () => z3Init.em.PThread.terminateAllThreads();
	}, 30000);

	afterAll(() => {
		cleanup();
	});

	it('should return empty sets for empty guidelines', async () => {
		const result = await analyseWorkflows([], z3);
		expect(result.guidelineIdMap.size).toBe(0);
		expect(result.choiceExclusivePairs.size).toBe(0);
		expect(result.canCoOccurPairs.size).toBe(0);
	});

	it('should map recommendation IDs to guideline indices', async () => {
		const guidelines = [guideline(1, [10, 20]), guideline(2, [30, 40])];
		const result = await analyseWorkflows(guidelines, z3);
		expect(result.guidelineIdMap.get(10)).toBe(0);
		expect(result.guidelineIdMap.get(20)).toBe(0);
		expect(result.guidelineIdMap.get(30)).toBe(1);
		expect(result.guidelineIdMap.get(40)).toBe(1);
	});

	it('should mark all intra-guideline pairs as co-occurring when no workflow', async () => {
		const guidelines = [guideline(1, [10, 20, 30])];
		const result = await analyseWorkflows(guidelines, z3);
		expect(result.canCoOccurPairs.has(pairKey(10, 20))).toBe(true);
		expect(result.canCoOccurPairs.has(pairKey(10, 30))).toBe(true);
		expect(result.canCoOccurPairs.has(pairKey(20, 30))).toBe(true);
	});

	it('should detect choice-exclusive pairs from workflow', async () => {
		const workflow: WorkflowData = {
			nodes: [node('s', 'start'), node('c1', 'choice'), recNode('r1', 10), recNode('r2', 20)],
			edges: [edge('e0', 's', 'c1'), edge('e1', 'c1', 'r1'), edge('e2', 'c1', 'r2')]
		};
		const guidelines = [guideline(1, [10, 20], workflow)];
		const result = await analyseWorkflows(guidelines, z3);
		expect(result.choiceExclusivePairs.has(pairKey(10, 20))).toBe(true);
	});

	it('should detect co-occurring pairs from sequential workflow', async () => {
		const workflow: WorkflowData = {
			nodes: [node('s', 'start'), recNode('r1', 10, 'Start'), recNode('r2', 20, 'Start')],
			edges: [edge('e1', 's', 'r1'), edge('e2', 'r1', 'r2')]
		};
		const guidelines = [guideline(1, [10, 20], workflow)];
		const result = await analyseWorkflows(guidelines, z3);
		expect(result.canCoOccurPairs.has(pairKey(10, 20))).toBe(true);
	});

	it('should mark cross-guideline pairs as co-occurring when no path conditions', async () => {
		const g1 = guideline(1, [10]);
		const g2 = guideline(2, [20]);
		const result = await analyseWorkflows([g1, g2], z3);
		expect(result.canCoOccurPairs.has(pairKey(10, 20))).toBe(true);
	});

	it('should mark cross-guideline pairs as co-occurring when path conditions are compatible', async () => {
		// Guideline 1: decision -> age > 65 -> rec 10
		// Guideline 2: decision -> age > 50 -> rec 20
		// These overlap (e.g. age = 70) so they should co-occur
		const wf1: WorkflowData = {
			nodes: [node('s', 'start'), node('d', 'decision'), recNode('r1', 10)],
			edges: [
				edge('e0', 's', 'd'),
				conditionEdge('e1', 'd', 'r1', {
					operator: 'AND',
					conditions: [{ type: 'age_check', operator: 'gt', age: 65 }]
				})
			]
		};
		const wf2: WorkflowData = {
			nodes: [node('s', 'start'), node('d', 'decision'), recNode('r2', 20)],
			edges: [
				edge('e0', 's', 'd'),
				conditionEdge('e1', 'd', 'r2', {
					operator: 'AND',
					conditions: [{ type: 'age_check', operator: 'gt', age: 50 }]
				})
			]
		};
		const g1 = guideline(1, [10], wf1);
		const g2 = guideline(2, [20], wf2);
		const result = await analyseWorkflows([g1, g2], z3);
		expect(result.canCoOccurPairs.has(pairKey(10, 20))).toBe(true);
	});

	it('should NOT mark cross-guideline pairs as co-occurring when path conditions are mutually exclusive', async () => {
		// Guideline 1: decision -> age > 65 -> rec 10
		// Guideline 2: decision -> age < 50 -> rec 20
		// These are mutually exclusive — no age satisfies both
		const wf1: WorkflowData = {
			nodes: [node('s', 'start'), node('d', 'decision'), recNode('r1', 10)],
			edges: [
				edge('e0', 's', 'd'),
				conditionEdge('e1', 'd', 'r1', {
					operator: 'AND',
					conditions: [{ type: 'age_check', operator: 'gt', age: 65 }]
				})
			]
		};
		const wf2: WorkflowData = {
			nodes: [node('s', 'start'), node('d', 'decision'), recNode('r2', 20)],
			edges: [
				edge('e0', 's', 'd'),
				conditionEdge('e1', 'd', 'r2', {
					operator: 'AND',
					conditions: [{ type: 'age_check', operator: 'lt', age: 50 }]
				})
			]
		};
		const g1 = guideline(1, [10], wf1);
		const g2 = guideline(2, [20], wf2);
		const result = await analyseWorkflows([g1, g2], z3);
		expect(result.canCoOccurPairs.has(pairKey(10, 20))).toBe(false);
	});

	it('should handle cross-guideline mutual exclusivity via opposite code checks', async () => {
		// Guideline 1: has diabetes -> rec 10
		// Guideline 2: does not have diabetes -> rec 20
		const wf1: WorkflowData = {
			nodes: [node('s', 'start'), node('d', 'decision'), recNode('r1', 10)],
			edges: [
				edge('e0', 's', 'd'),
				conditionEdge('e1', 'd', 'r1', {
					operator: 'AND',
					conditions: [
						{
							type: 'code_check',
							snomedCode: '73211009',
							snomedDisplay: 'Diabetes',
							has: true
						}
					]
				})
			]
		};
		const wf2: WorkflowData = {
			nodes: [node('s', 'start'), node('d', 'decision'), recNode('r2', 20)],
			edges: [
				edge('e0', 's', 'd'),
				conditionEdge('e1', 'd', 'r2', {
					operator: 'AND',
					conditions: [
						{
							type: 'code_check',
							snomedCode: '73211009',
							snomedDisplay: 'Diabetes',
							has: false
						}
					]
				})
			]
		};
		const g1 = guideline(1, [10], wf1);
		const g2 = guideline(2, [20], wf2);
		const result = await analyseWorkflows([g1, g2], z3);
		expect(result.canCoOccurPairs.has(pairKey(10, 20))).toBe(false);
	});

	it('should handle default edges correctly for mutual exclusivity', async () => {
		// Guideline 1: decision -> age > 65 -> rec 10
		//                       -> (default) -> rec 11
		// Guideline 2: decision -> age > 65 -> rec 20
		//
		// rec 11 (behind default = NOT(age > 65) = age <= 65) vs rec 20 (age > 65)
		// => mutually exclusive
		// rec 10 (age > 65) vs rec 20 (age > 65)
		// => compatible
		const wf1: WorkflowData = {
			nodes: [node('s', 'start'), node('d', 'decision'), recNode('r1', 10), recNode('r1b', 11)],
			edges: [
				edge('e0', 's', 'd'),
				conditionEdge('e1', 'd', 'r1', {
					operator: 'AND',
					conditions: [{ type: 'age_check', operator: 'gt', age: 65 }]
				}),
				defaultEdge('e2', 'd', 'r1b')
			]
		};
		const wf2: WorkflowData = {
			nodes: [node('s', 'start'), node('d', 'decision'), recNode('r2', 20)],
			edges: [
				edge('e0', 's', 'd'),
				conditionEdge('e1', 'd', 'r2', {
					operator: 'AND',
					conditions: [{ type: 'age_check', operator: 'gt', age: 65 }]
				})
			]
		};
		const g1 = guideline(1, [10, 11], wf1);
		const g2 = guideline(2, [20], wf2);
		const result = await analyseWorkflows([g1, g2], z3);
		// rec 10 (age>65) + rec 20 (age>65) => compatible
		expect(result.canCoOccurPairs.has(pairKey(10, 20))).toBe(true);
		// rec 11 (NOT age>65, i.e. age<=65) + rec 20 (age>65) => mutually exclusive
		expect(result.canCoOccurPairs.has(pairKey(11, 20))).toBe(false);
	});

	it('should allow the same rec-ID pair in both choiceExclusive and canCoOccur from different node instances', async () => {
		// Guideline 1 workflow:
		//   choice -> rec10 (node r1)
		//          -> rec20 (node r2) -> rec10 (node r3)
		//
		// r1 and r2 are direct children of choice => choice-exclusive node pair (r1, r2)
		// After mapping: choiceExclusivePairs contains pairKey(10, 20)
		//
		// On the second branch, r2 (Start rec20) then r3 (Start rec10) both active
		// => co-occurring node pair (r2, r3) which is NOT in the exclusive set
		// After mapping: canCoOccurPairs contains pairKey(10, 20)
		//
		// Result: pairKey(10, 20) exists in BOTH sets — this is the key behavior.
		const workflow: WorkflowData = {
			nodes: [
				node('s', 'start'),
				node('c1', 'choice'),
				recNode('r1', 10, 'Start'),
				recNode('r2', 20, 'Start'),
				recNode('r3', 10, 'Start')
			],
			edges: [
				edge('e0', 's', 'c1'),
				edge('e1', 'c1', 'r1'),
				edge('e2', 'c1', 'r2'),
				edge('e3', 'r2', 'r3')
			]
		};
		const guidelines = [guideline(1, [10, 20], workflow)];
		const result = await analyseWorkflows(guidelines, z3);
		// Both facts coexist for the same rec-ID pair
		expect(result.choiceExclusivePairs.has(pairKey(10, 20))).toBe(true);
		expect(result.canCoOccurPairs.has(pairKey(10, 20))).toBe(true);
	});

	it('should not include rec-ID pair in canCoOccur when all node instances are exclusive', async () => {
		// Guideline 1 workflow:
		//   choice -> rec10 (node r1)
		//          -> rec20 (node r2)
		//
		// r1 and r2 are choice-exclusive. There is no other path where rec10 and rec20
		// co-occur. So the rec-ID pair (10,20) should be in choiceExclusive only,
		// NOT in canCoOccur.
		const workflow: WorkflowData = {
			nodes: [
				node('s', 'start'),
				node('c1', 'choice'),
				recNode('r1', 10, 'Start'),
				recNode('r2', 20, 'Start')
			],
			edges: [edge('e0', 's', 'c1'), edge('e1', 'c1', 'r1'), edge('e2', 'c1', 'r2')]
		};
		const guidelines = [guideline(1, [10, 20], workflow)];
		const result = await analyseWorkflows(guidelines, z3);
		expect(result.choiceExclusivePairs.has(pairKey(10, 20))).toBe(true);
		expect(result.canCoOccurPairs.has(pairKey(10, 20))).toBe(false);
	});

	it('should handle multiple paths to a recommendation (any path compatible => co-occur)', async () => {
		// Guideline 1: decision -> age > 65 -> rec 10
		//                       -> has diabetes -> rec 10 (same rec, reachable via 2 paths)
		// Guideline 2: decision -> age < 50 -> rec 20
		//
		// Path 1 to rec 10: age > 65 — mutually exclusive with age < 50
		// Path 2 to rec 10: has diabetes — NOT mutually exclusive with age < 50
		// Since rec 10 has at least one compatible path with rec 20, they should co-occur
		const wf1: WorkflowData = {
			nodes: [node('s', 'start'), node('d', 'decision'), recNode('r1a', 10), recNode('r1b', 10)],
			edges: [
				edge('e0', 's', 'd'),
				conditionEdge('e1', 'd', 'r1a', {
					operator: 'AND',
					conditions: [{ type: 'age_check', operator: 'gt', age: 65 }]
				}),
				conditionEdge('e2', 'd', 'r1b', {
					operator: 'AND',
					conditions: [
						{
							type: 'code_check',
							snomedCode: '73211009',
							snomedDisplay: 'Diabetes',
							has: true
						}
					]
				})
			]
		};
		const wf2: WorkflowData = {
			nodes: [node('s', 'start'), node('d', 'decision'), recNode('r2', 20)],
			edges: [
				edge('e0', 's', 'd'),
				conditionEdge('e1', 'd', 'r2', {
					operator: 'AND',
					conditions: [{ type: 'age_check', operator: 'lt', age: 50 }]
				})
			]
		};
		const g1 = guideline(1, [10], wf1);
		const g2 = guideline(2, [20], wf2);
		const result = await analyseWorkflows([g1, g2], z3);
		// rec 10 (has diabetes path) + rec 20 (age < 50) => compatible
		expect(result.canCoOccurPairs.has(pairKey(10, 20))).toBe(true);
	});
});
