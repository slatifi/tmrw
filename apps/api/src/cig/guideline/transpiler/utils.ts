import { Condition, ConditionGroup, WorkflowData } from '@repo/shared-types';

export function generateForwardAdjacencyList(workflow: WorkflowData): Record<string, string[]> {
	const adjacencyList: Record<string, string[]> = {};
	workflow.edges.forEach((edge) => {
		if (!adjacencyList[edge.source]) {
			adjacencyList[edge.source] = [];
		}
		adjacencyList[edge.source].push(edge.target);
	});
	return adjacencyList;
}

export function generateReverseAdjacencyList(workflow: WorkflowData): Record<string, string[]> {
	const adjacencyList: Record<string, string[]> = {};
	workflow.edges.forEach((edge) => {
		if (!adjacencyList[edge.target]) {
			adjacencyList[edge.target] = [];
		}
		adjacencyList[edge.target].push(edge.source);
	});
	return adjacencyList;
}

export function conditionToFeel(condition: Condition): string {
	switch (condition.type) {
		case 'code_check':
			const contains = `list contains(codelist.code, "${condition.snomedCode}")`;
			return condition.has ? contains : `not(${contains})`;
		case 'age_check':
			if (condition.operator === 'gt') {
				return `age &gt; ${condition.age}`;
			} else if (condition.operator === 'lt') {
				return `age &lt; ${condition.age}`;
			} else if (condition.operator === 'eq') {
				return `age = ${condition.age}`;
			} else if (condition.operator === 'between') {
				return `age &gt;= ${condition.ageMin} and age &lt;= ${condition.ageMax}`;
			} else {
				throw Error(`Unsupported age check operator: ${condition.operator}`);
			}
		case 'numeric_check': {
			const match = `numerics[code = "${condition.snomedCode}"][1]`;
			const op = condition.operator === 'gt' ? '&gt;' : condition.operator === 'lt' ? '&lt;' : '=';
			if (
				condition.operator !== 'gt' &&
				condition.operator !== 'lt' &&
				condition.operator !== 'eq'
			) {
				throw Error(`Unsupported numeric check operator: ${condition.operator}`);
			}
			return `(if ${match} != null then ${match}.value ${op} ${condition.value} else false)`;
		}
		default:
			throw new Error('Unsupported condition type');
	}
}

export function conditionGroupToFeel(conditionGroup: ConditionGroup): string {
	if (conditionGroup.conditions.length === 0) {
		return 'true';
	}

	if (conditionGroup.conditions.length === 1) {
		return conditionToFeel(conditionGroup.conditions[0]);
	}

	const feelConditions = conditionGroup.conditions.map(conditionToFeel);
	return `(${feelConditions.join(` ${conditionGroup.operator.toLowerCase()} `)})`;
}
