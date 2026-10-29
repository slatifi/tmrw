import { WorkflowData, WorkflowNode, WorkflowEdge } from '@repo/shared-types';
import { collectPathConditions, checkPathConditionsCompatible } from './conditions';
import { PathConditions } from './types';
import { Context, init } from 'z3-solver';
import { buildWorkflowIndex } from './utils';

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

// ---------------------------------------------------------------------------
// collectPathConditions
// ---------------------------------------------------------------------------

describe('collectPathConditions', () => {
	it('should return empty map for workflow with only start node', () => {
		const workflow: WorkflowData = {
			nodes: [node('s', 'start')],
			edges: []
		};
		const result = collectPathConditions(buildWorkflowIndex(workflow));
		expect(result.size).toBe(0);
	});

	it('should return empty paths for recommendation reachable with no conditions', () => {
		const workflow: WorkflowData = {
			nodes: [node('s', 'start'), recNode('r1', 10)],
			edges: [edge('e1', 's', 'r1')]
		};
		const result = collectPathConditions(buildWorkflowIndex(workflow));
		expect(result.has(10)).toBe(true);
		const paths = result.get(10)!.paths;
		expect(paths).toHaveLength(1);
		expect(paths[0]).toHaveLength(0); // no conditions on the path
	});

	it('should collect a single condition group for a conditional edge', () => {
		const workflow: WorkflowData = {
			nodes: [node('s', 'start'), node('d', 'decision'), recNode('r1', 10)],
			edges: [
				edge('e0', 's', 'd'),
				conditionEdge('e1', 'd', 'r1', {
					operator: 'AND',
					conditions: [{ type: 'age_check', operator: 'gt', age: 65 }]
				})
			]
		};
		const result = collectPathConditions(buildWorkflowIndex(workflow));
		expect(result.has(10)).toBe(true);
		const paths = result.get(10)!.paths;
		expect(paths).toHaveLength(1);
		expect(paths[0]).toHaveLength(1);
		expect(paths[0][0].kind).toBe('group');
		if (paths[0][0].kind === 'group') {
			expect(paths[0][0].group.conditions).toHaveLength(1);
			expect(paths[0][0].group.conditions[0].type).toBe('age_check');
		}
	});

	it('should record negated sibling groups for default edges on decision nodes', () => {
		// decision -> age > 65 -> rec 10
		//          -> (default) -> rec 20
		const workflow: WorkflowData = {
			nodes: [node('s', 'start'), node('d', 'decision'), recNode('r1', 10), recNode('r2', 20)],
			edges: [
				edge('e0', 's', 'd'),
				conditionEdge('e1', 'd', 'r1', {
					operator: 'AND',
					conditions: [{ type: 'age_check', operator: 'gt', age: 65 }]
				}),
				defaultEdge('e2', 'd', 'r2')
			]
		};
		const result = collectPathConditions(buildWorkflowIndex(workflow));

		// rec 10: should have kind=group with the age condition
		const paths10 = result.get(10)!.paths;
		expect(paths10).toHaveLength(1);
		expect(paths10[0][0].kind).toBe('group');

		// rec 20: should have kind=negated with the sibling age condition group
		const paths20 = result.get(20)!.paths;
		expect(paths20).toHaveLength(1);
		expect(paths20[0]).toHaveLength(1);
		expect(paths20[0][0].kind).toBe('negated');
		if (paths20[0][0].kind === 'negated') {
			expect(paths20[0][0].groups).toHaveLength(1);
			expect(paths20[0][0].groups[0].conditions[0].type).toBe('age_check');
		}
	});

	it('should collect multiple sibling groups for default edge negation', () => {
		// decision -> age > 65 -> rec 10
		//          -> has diabetes -> rec 20
		//          -> (default) -> rec 30
		const workflow: WorkflowData = {
			nodes: [
				node('s', 'start'),
				node('d', 'decision'),
				recNode('r1', 10),
				recNode('r2', 20),
				recNode('r3', 30)
			],
			edges: [
				edge('e0', 's', 'd'),
				conditionEdge('e1', 'd', 'r1', {
					operator: 'AND',
					conditions: [{ type: 'age_check', operator: 'gt', age: 65 }]
				}),
				conditionEdge('e2', 'd', 'r2', {
					operator: 'AND',
					conditions: [
						{
							type: 'code_check',
							snomedCode: '73211009',
							snomedDisplay: 'Diabetes',
							has: true
						}
					]
				}),
				defaultEdge('e3', 'd', 'r3')
			]
		};
		const result = collectPathConditions(buildWorkflowIndex(workflow));

		const paths30 = result.get(30)!.paths;
		expect(paths30).toHaveLength(1);
		expect(paths30[0]).toHaveLength(1);
		expect(paths30[0][0].kind).toBe('negated');
		if (paths30[0][0].kind === 'negated') {
			expect(paths30[0][0].groups).toHaveLength(2);
		}
	});

	it('should treat default edge as unconditional when no sibling conditions exist', () => {
		// decision with only a default edge and no conditional siblings
		const workflow: WorkflowData = {
			nodes: [node('s', 'start'), node('d', 'decision'), recNode('r1', 10)],
			edges: [edge('e0', 's', 'd'), defaultEdge('e1', 'd', 'r1')]
		};
		const result = collectPathConditions(buildWorkflowIndex(workflow));
		const paths10 = result.get(10)!.paths;
		expect(paths10).toHaveLength(1);
		// No conditions should be on the path since default is unconditional here
		expect(paths10[0]).toHaveLength(0);
	});

	it('should collect multiple paths to the same recommendation', () => {
		// decision -> age > 65 -> rec 10
		//          -> has diabetes -> rec 10 (same rec, different node)
		const workflow: WorkflowData = {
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
		const result = collectPathConditions(buildWorkflowIndex(workflow));
		const paths10 = result.get(10)!.paths;
		expect(paths10).toHaveLength(2); // two paths to the same rec
		// Verify each path has exactly one edge condition
		expect(paths10[0]).toHaveLength(1);
		expect(paths10[1]).toHaveLength(1);
	});

	it('should chain conditions along sequential decision nodes', () => {
		// start -> decision1 (age > 65) -> decision2 (has diabetes) -> rec 10
		const workflow: WorkflowData = {
			nodes: [
				node('s', 'start'),
				node('d1', 'decision'),
				node('d2', 'decision'),
				recNode('r1', 10)
			],
			edges: [
				edge('e0', 's', 'd1'),
				conditionEdge('e1', 'd1', 'd2', {
					operator: 'AND',
					conditions: [{ type: 'age_check', operator: 'gt', age: 65 }]
				}),
				conditionEdge('e2', 'd2', 'r1', {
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
		const result = collectPathConditions(buildWorkflowIndex(workflow));
		const paths10 = result.get(10)!.paths;
		expect(paths10).toHaveLength(1);
		// Path should have 2 edge conditions: age > 65 AND has diabetes
		expect(paths10[0]).toHaveLength(2);
		expect(paths10[0][0].kind).toBe('group');
		expect(paths10[0][1].kind).toBe('group');
	});

	it('should not add conditions for non-decision unconditional edges', () => {
		// start -> rec1 -> rec2 (no decision, no conditions)
		const workflow: WorkflowData = {
			nodes: [node('s', 'start'), recNode('r1', 10), recNode('r2', 20)],
			edges: [edge('e1', 's', 'r1'), edge('e2', 'r1', 'r2')]
		};
		const result = collectPathConditions(buildWorkflowIndex(workflow));
		expect(result.get(10)!.paths[0]).toHaveLength(0);
		expect(result.get(20)!.paths[0]).toHaveLength(0);
	});

	it('should handle workflow with no start node', () => {
		const workflow: WorkflowData = {
			nodes: [recNode('r1', 10)],
			edges: []
		};
		const result = collectPathConditions(buildWorkflowIndex(workflow));
		expect(result.size).toBe(0);
	});

	it('should prepend guideline snomedCode condition to all paths when provided', () => {
		const workflow: WorkflowData = {
			nodes: [node('s', 'start'), node('d', 'decision'), recNode('r1', 10)],
			edges: [
				edge('e0', 's', 'd'),
				conditionEdge('e1', 'd', 'r1', {
					operator: 'AND',
					conditions: [{ type: 'age_check', operator: 'gt', age: 65 }]
				})
			]
		};
		const result = collectPathConditions(buildWorkflowIndex(workflow), '38341003');
		const paths = result.get(10)!.paths;
		expect(paths).toHaveLength(1);
		expect(paths[0]).toHaveLength(2);
		expect(paths[0][0]).toEqual({
			kind: 'group',
			group: {
				operator: 'AND',
				conditions: [
					{
						type: 'code_check',
						snomedCode: '38341003',
						snomedDisplay: '',
						has: true
					}
				]
			}
		});
		expect(paths[0][1].kind).toBe('group');
	});
});

// ---------------------------------------------------------------------------
// checkPathConditionsCompatible (requires Z3)
// ---------------------------------------------------------------------------

describe('checkPathConditionsCompatible', () => {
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

	it('should return true when either has empty paths (conservative)', async () => {
		const empty: PathConditions = { paths: [] };
		const nonEmpty: PathConditions = {
			paths: [
				[
					{
						kind: 'group',
						group: {
							operator: 'AND',
							conditions: [{ type: 'age_check', operator: 'gt', age: 65 }]
						}
					}
				]
			]
		};
		expect(await checkPathConditionsCompatible(z3, empty, nonEmpty)).toBe(true);
		expect(await checkPathConditionsCompatible(z3, nonEmpty, empty)).toBe(true);
		expect(await checkPathConditionsCompatible(z3, empty, empty)).toBe(true);
	});

	it('should return true for compatible age ranges (overlapping)', async () => {
		const condA: PathConditions = {
			paths: [
				[
					{
						kind: 'group',
						group: {
							operator: 'AND',
							conditions: [{ type: 'age_check', operator: 'gt', age: 50 }]
						}
					}
				]
			]
		};
		const condB: PathConditions = {
			paths: [
				[
					{
						kind: 'group',
						group: {
							operator: 'AND',
							conditions: [{ type: 'age_check', operator: 'gt', age: 30 }]
						}
					}
				]
			]
		};
		expect(await checkPathConditionsCompatible(z3, condA, condB)).toBe(true);
	});

	it('should return false for mutually exclusive age ranges', async () => {
		const condA: PathConditions = {
			paths: [
				[
					{
						kind: 'group',
						group: {
							operator: 'AND',
							conditions: [{ type: 'age_check', operator: 'gt', age: 65 }]
						}
					}
				]
			]
		};
		const condB: PathConditions = {
			paths: [
				[
					{
						kind: 'group',
						group: {
							operator: 'AND',
							conditions: [{ type: 'age_check', operator: 'lt', age: 50 }]
						}
					}
				]
			]
		};
		expect(await checkPathConditionsCompatible(z3, condA, condB)).toBe(false);
	});

	it('should return false for opposite code_check conditions', async () => {
		const condA: PathConditions = {
			paths: [
				[
					{
						kind: 'group',
						group: {
							operator: 'AND',
							conditions: [
								{
									type: 'code_check',
									snomedCode: '73211009',
									snomedDisplay: 'Diabetes',
									has: true
								}
							]
						}
					}
				]
			]
		};
		const condB: PathConditions = {
			paths: [
				[
					{
						kind: 'group',
						group: {
							operator: 'AND',
							conditions: [
								{
									type: 'code_check',
									snomedCode: '73211009',
									snomedDisplay: 'Diabetes',
									has: false
								}
							]
						}
					}
				]
			]
		};
		expect(await checkPathConditionsCompatible(z3, condA, condB)).toBe(false);
	});

	it('should return true for same code_check conditions', async () => {
		const condA: PathConditions = {
			paths: [
				[
					{
						kind: 'group',
						group: {
							operator: 'AND',
							conditions: [
								{
									type: 'code_check',
									snomedCode: '73211009',
									snomedDisplay: 'Diabetes',
									has: true
								}
							]
						}
					}
				]
			]
		};
		const condB: PathConditions = {
			paths: [
				[
					{
						kind: 'group',
						group: {
							operator: 'AND',
							conditions: [
								{
									type: 'code_check',
									snomedCode: '73211009',
									snomedDisplay: 'Diabetes',
									has: true
								}
							]
						}
					}
				]
			]
		};
		expect(await checkPathConditionsCompatible(z3, condA, condB)).toBe(true);
	});

	it('should return false for mutually exclusive numeric_check conditions', async () => {
		const condA: PathConditions = {
			paths: [
				[
					{
						kind: 'group',
						group: {
							operator: 'AND',
							conditions: [
								{
									type: 'numeric_check',
									snomedCode: '271649006',
									snomedDisplay: 'Systolic BP',
									operator: 'gt',
									value: 140
								}
							]
						}
					}
				]
			]
		};
		const condB: PathConditions = {
			paths: [
				[
					{
						kind: 'group',
						group: {
							operator: 'AND',
							conditions: [
								{
									type: 'numeric_check',
									snomedCode: '271649006',
									snomedDisplay: 'Systolic BP',
									operator: 'lt',
									value: 120
								}
							]
						}
					}
				]
			]
		};
		expect(await checkPathConditionsCompatible(z3, condA, condB)).toBe(false);
	});

	it('should return true for compatible numeric_check conditions', async () => {
		const condA: PathConditions = {
			paths: [
				[
					{
						kind: 'group',
						group: {
							operator: 'AND',
							conditions: [
								{
									type: 'numeric_check',
									snomedCode: '271649006',
									snomedDisplay: 'Systolic BP',
									operator: 'gt',
									value: 120
								}
							]
						}
					}
				]
			]
		};
		const condB: PathConditions = {
			paths: [
				[
					{
						kind: 'group',
						group: {
							operator: 'AND',
							conditions: [
								{
									type: 'numeric_check',
									snomedCode: '271649006',
									snomedDisplay: 'Systolic BP',
									operator: 'gt',
									value: 100
								}
							]
						}
					}
				]
			]
		};
		expect(await checkPathConditionsCompatible(z3, condA, condB)).toBe(true);
	});

	it('should handle negated edge conditions (default branch semantics)', async () => {
		// condA: NOT(age > 65) — i.e., age <= 65
		// condB: age > 65
		// These are mutually exclusive
		const condA: PathConditions = {
			paths: [
				[
					{
						kind: 'negated',
						groups: [
							{
								operator: 'AND',
								conditions: [{ type: 'age_check', operator: 'gt', age: 65 }]
							}
						]
					}
				]
			]
		};
		const condB: PathConditions = {
			paths: [
				[
					{
						kind: 'group',
						group: {
							operator: 'AND',
							conditions: [{ type: 'age_check', operator: 'gt', age: 65 }]
						}
					}
				]
			]
		};
		expect(await checkPathConditionsCompatible(z3, condA, condB)).toBe(false);
	});

	it('should handle negated edge conditions that are compatible', async () => {
		// condA: NOT(age > 65) — i.e., age <= 65
		// condB: age < 50
		// These are compatible (e.g. age = 40)
		const condA: PathConditions = {
			paths: [
				[
					{
						kind: 'negated',
						groups: [
							{
								operator: 'AND',
								conditions: [{ type: 'age_check', operator: 'gt', age: 65 }]
							}
						]
					}
				]
			]
		};
		const condB: PathConditions = {
			paths: [
				[
					{
						kind: 'group',
						group: {
							operator: 'AND',
							conditions: [{ type: 'age_check', operator: 'lt', age: 50 }]
						}
					}
				]
			]
		};
		expect(await checkPathConditionsCompatible(z3, condA, condB)).toBe(true);
	});

	it('should handle multiple negated groups (default with multiple siblings)', async () => {
		// condA: NOT(age > 65) AND NOT(has diabetes) — default edge
		// condB: has diabetes
		// These are mutually exclusive: condA requires NOT(has diabetes), condB requires has diabetes
		const condA: PathConditions = {
			paths: [
				[
					{
						kind: 'negated',
						groups: [
							{
								operator: 'AND',
								conditions: [{ type: 'age_check', operator: 'gt', age: 65 }]
							},
							{
								operator: 'AND',
								conditions: [
									{
										type: 'code_check',
										snomedCode: '73211009',
										snomedDisplay: 'Diabetes',
										has: true
									}
								]
							}
						]
					}
				]
			]
		};
		const condB: PathConditions = {
			paths: [
				[
					{
						kind: 'group',
						group: {
							operator: 'AND',
							conditions: [
								{
									type: 'code_check',
									snomedCode: '73211009',
									snomedDisplay: 'Diabetes',
									has: true
								}
							]
						}
					}
				]
			]
		};
		expect(await checkPathConditionsCompatible(z3, condA, condB)).toBe(false);
	});

	it('should return true when multiple paths exist and at least one is compatible', async () => {
		// condA has two paths:
		//   Path 1: age > 65 (mutually exclusive with condB's age < 50)
		//   Path 2: has diabetes (compatible with condB's age < 50)
		// condB: age < 50
		// Should be compatible because path 2 of A is compatible with condB
		const condA: PathConditions = {
			paths: [
				[
					{
						kind: 'group',
						group: {
							operator: 'AND',
							conditions: [{ type: 'age_check', operator: 'gt', age: 65 }]
						}
					}
				],
				[
					{
						kind: 'group',
						group: {
							operator: 'AND',
							conditions: [
								{
									type: 'code_check',
									snomedCode: '73211009',
									snomedDisplay: 'Diabetes',
									has: true
								}
							]
						}
					}
				]
			]
		};
		const condB: PathConditions = {
			paths: [
				[
					{
						kind: 'group',
						group: {
							operator: 'AND',
							conditions: [{ type: 'age_check', operator: 'lt', age: 50 }]
						}
					}
				]
			]
		};
		expect(await checkPathConditionsCompatible(z3, condA, condB)).toBe(true);
	});

	it('should return false when all paths are mutually exclusive', async () => {
		// condA has two paths, both exclusive with condB:
		//   Path 1: age > 65 (exclusive with condB's age < 50)
		//   Path 2: age > 80 (exclusive with condB's age < 50)
		// condB: age < 50
		const condA: PathConditions = {
			paths: [
				[
					{
						kind: 'group',
						group: {
							operator: 'AND',
							conditions: [{ type: 'age_check', operator: 'gt', age: 65 }]
						}
					}
				],
				[
					{
						kind: 'group',
						group: {
							operator: 'AND',
							conditions: [{ type: 'age_check', operator: 'gt', age: 80 }]
						}
					}
				]
			]
		};
		const condB: PathConditions = {
			paths: [
				[
					{
						kind: 'group',
						group: {
							operator: 'AND',
							conditions: [{ type: 'age_check', operator: 'lt', age: 50 }]
						}
					}
				]
			]
		};
		expect(await checkPathConditionsCompatible(z3, condA, condB)).toBe(false);
	});

	it('should handle OR condition groups correctly', async () => {
		// condA: (age > 80 OR has diabetes) — some interpretation satisfies age < 50
		// condB: age < 50
		// Compatible because: has diabetes AND age < 50 can both be true
		const condA: PathConditions = {
			paths: [
				[
					{
						kind: 'group',
						group: {
							operator: 'OR',
							conditions: [
								{ type: 'age_check', operator: 'gt', age: 80 },
								{
									type: 'code_check',
									snomedCode: '73211009',
									snomedDisplay: 'Diabetes',
									has: true
								}
							]
						}
					}
				]
			]
		};
		const condB: PathConditions = {
			paths: [
				[
					{
						kind: 'group',
						group: {
							operator: 'AND',
							conditions: [{ type: 'age_check', operator: 'lt', age: 50 }]
						}
					}
				]
			]
		};
		expect(await checkPathConditionsCompatible(z3, condA, condB)).toBe(true);
	});

	it('should handle age_check with between operator', async () => {
		// condA: age between 60 and 80
		// condB: age > 70
		// Compatible (e.g. age = 75)
		const condA: PathConditions = {
			paths: [
				[
					{
						kind: 'group',
						group: {
							operator: 'AND',
							conditions: [{ type: 'age_check', operator: 'between', ageMin: 60, ageMax: 80 }]
						}
					}
				]
			]
		};
		const condB: PathConditions = {
			paths: [
				[
					{
						kind: 'group',
						group: {
							operator: 'AND',
							conditions: [{ type: 'age_check', operator: 'gt', age: 70 }]
						}
					}
				]
			]
		};
		expect(await checkPathConditionsCompatible(z3, condA, condB)).toBe(true);
	});

	it('should handle age_check between that is mutually exclusive', async () => {
		// condA: age between 60 and 70
		// condB: age > 80
		// Mutually exclusive
		const condA: PathConditions = {
			paths: [
				[
					{
						kind: 'group',
						group: {
							operator: 'AND',
							conditions: [{ type: 'age_check', operator: 'between', ageMin: 60, ageMax: 70 }]
						}
					}
				]
			]
		};
		const condB: PathConditions = {
			paths: [
				[
					{
						kind: 'group',
						group: {
							operator: 'AND',
							conditions: [{ type: 'age_check', operator: 'gt', age: 80 }]
						}
					}
				]
			]
		};
		expect(await checkPathConditionsCompatible(z3, condA, condB)).toBe(false);
	});

	it('should handle age_check eq operator', async () => {
		// condA: age = 65
		// condB: age > 60
		// Compatible
		const condA: PathConditions = {
			paths: [
				[
					{
						kind: 'group',
						group: {
							operator: 'AND',
							conditions: [{ type: 'age_check', operator: 'eq', age: 65 }]
						}
					}
				]
			]
		};
		const condB: PathConditions = {
			paths: [
				[
					{
						kind: 'group',
						group: {
							operator: 'AND',
							conditions: [{ type: 'age_check', operator: 'gt', age: 60 }]
						}
					}
				]
			]
		};
		expect(await checkPathConditionsCompatible(z3, condA, condB)).toBe(true);
	});

	it('should handle age_check eq that is mutually exclusive', async () => {
		// condA: age = 65
		// condB: age < 60
		// Mutually exclusive
		const condA: PathConditions = {
			paths: [
				[
					{
						kind: 'group',
						group: {
							operator: 'AND',
							conditions: [{ type: 'age_check', operator: 'eq', age: 65 }]
						}
					}
				]
			]
		};
		const condB: PathConditions = {
			paths: [
				[
					{
						kind: 'group',
						group: {
							operator: 'AND',
							conditions: [{ type: 'age_check', operator: 'lt', age: 60 }]
						}
					}
				]
			]
		};
		expect(await checkPathConditionsCompatible(z3, condA, condB)).toBe(false);
	});

	it('should handle numeric_check eq operator', async () => {
		// condA: systolic_bp = 140
		// condB: systolic_bp > 130
		// Compatible
		const condA: PathConditions = {
			paths: [
				[
					{
						kind: 'group',
						group: {
							operator: 'AND',
							conditions: [
								{
									type: 'numeric_check',
									snomedCode: '271649006',
									snomedDisplay: 'Systolic BP',
									operator: 'eq',
									value: 140
								}
							]
						}
					}
				]
			]
		};
		const condB: PathConditions = {
			paths: [
				[
					{
						kind: 'group',
						group: {
							operator: 'AND',
							conditions: [
								{
									type: 'numeric_check',
									snomedCode: '271649006',
									snomedDisplay: 'Systolic BP',
									operator: 'gt',
									value: 130
								}
							]
						}
					}
				]
			]
		};
		expect(await checkPathConditionsCompatible(z3, condA, condB)).toBe(true);
	});

	it('should handle mixed condition types on the same path', async () => {
		// condA: age > 65 AND has diabetes
		// condB: age > 50 AND NOT has diabetes
		// Mutually exclusive (diabetes conflict)
		const condA: PathConditions = {
			paths: [
				[
					{
						kind: 'group',
						group: {
							operator: 'AND',
							conditions: [
								{ type: 'age_check', operator: 'gt', age: 65 },
								{
									type: 'code_check',
									snomedCode: '73211009',
									snomedDisplay: 'Diabetes',
									has: true
								}
							]
						}
					}
				]
			]
		};
		const condB: PathConditions = {
			paths: [
				[
					{
						kind: 'group',
						group: {
							operator: 'AND',
							conditions: [
								{ type: 'age_check', operator: 'gt', age: 50 },
								{
									type: 'code_check',
									snomedCode: '73211009',
									snomedDisplay: 'Diabetes',
									has: false
								}
							]
						}
					}
				]
			]
		};
		expect(await checkPathConditionsCompatible(z3, condA, condB)).toBe(false);
	});

	it('should handle mixed conditions that are compatible', async () => {
		// condA: age > 65 AND has diabetes
		// condB: age > 50 AND systolic BP > 140
		// Compatible (e.g. age=70, has diabetes, BP=150)
		const condA: PathConditions = {
			paths: [
				[
					{
						kind: 'group',
						group: {
							operator: 'AND',
							conditions: [
								{ type: 'age_check', operator: 'gt', age: 65 },
								{
									type: 'code_check',
									snomedCode: '73211009',
									snomedDisplay: 'Diabetes',
									has: true
								}
							]
						}
					}
				]
			]
		};
		const condB: PathConditions = {
			paths: [
				[
					{
						kind: 'group',
						group: {
							operator: 'AND',
							conditions: [
								{ type: 'age_check', operator: 'gt', age: 50 },
								{
									type: 'numeric_check',
									snomedCode: '271649006',
									snomedDisplay: 'Systolic BP',
									operator: 'gt',
									value: 140
								}
							]
						}
					}
				]
			]
		};
		expect(await checkPathConditionsCompatible(z3, condA, condB)).toBe(true);
	});

	it('should handle chained edge conditions (multiple edges on a path)', async () => {
		// condA path: edge1(age > 65) AND edge2(has diabetes) — conjunction of two edges
		// condB: NOT has diabetes
		// Mutually exclusive (condA requires diabetes, condB requires NOT diabetes)
		const condA: PathConditions = {
			paths: [
				[
					{
						kind: 'group',
						group: {
							operator: 'AND',
							conditions: [{ type: 'age_check', operator: 'gt', age: 65 }]
						}
					},
					{
						kind: 'group',
						group: {
							operator: 'AND',
							conditions: [
								{
									type: 'code_check',
									snomedCode: '73211009',
									snomedDisplay: 'Diabetes',
									has: true
								}
							]
						}
					}
				]
			]
		};
		const condB: PathConditions = {
			paths: [
				[
					{
						kind: 'group',
						group: {
							operator: 'AND',
							conditions: [
								{
									type: 'code_check',
									snomedCode: '73211009',
									snomedDisplay: 'Diabetes',
									has: false
								}
							]
						}
					}
				]
			]
		};
		expect(await checkPathConditionsCompatible(z3, condA, condB)).toBe(false);
	});
});
