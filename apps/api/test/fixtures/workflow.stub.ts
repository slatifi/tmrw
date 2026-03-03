import { Workflow } from '@/cig/guideline/entities/workflow.entity';

export const workflowStub = {
	nodes: [
		{
			id: '1',
			type: 'start',
			position: { x: 0, y: 0 },
			data: {}
		}
	],
	edges: []
} as Workflow;
