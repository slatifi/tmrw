import type { Condition, ConditionGroup, EdgeConstraint } from './types';

function conditionToLabel(condition: Condition): string {
	switch (condition.type) {
		case 'code_check': {
			const name = condition.snomedDisplay || condition.snomedCode;
			return condition.has ? `has '${name}'` : `doesn't have '${name}'`;
		}
		case 'age_check': {
			switch (condition.operator) {
				case 'gt':
					return `age > ${condition.age ?? '?'}`;
				case 'lt':
					return `age < ${condition.age ?? '?'}`;
				case 'between':
					return `age ${condition.ageMin ?? '?'}-${condition.ageMax ?? '?'}`;
			}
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
