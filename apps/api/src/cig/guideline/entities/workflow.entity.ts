import { Prisma } from '@prisma/client';
import type {
	NodeType,
	WorkflowEdge,
	WorkflowNode,
	WorkflowNodePosition
} from '@repo/shared-types';
import { ApiProperty } from '@nestjs/swagger';

export class WorkflowNodePositionEntity implements WorkflowNodePosition {
	@ApiProperty()
	x: number;

	@ApiProperty()
	y: number;
}

export class WorkflowNodeEntity implements WorkflowNode {
	@ApiProperty()
	id: string;

	@ApiProperty()
	type: NodeType;

	@ApiProperty({ type: WorkflowNodePositionEntity })
	position: WorkflowNodePosition;

	@ApiProperty({ type: Object })
	data: Record<string, unknown>;
}

export class WorkflowEdgeEntity implements WorkflowEdge {
	@ApiProperty()
	id: string;

	@ApiProperty()
	source: string;

	@ApiProperty()
	target: string;

	@ApiProperty({ type: Object, required: false })
	data?: Record<string, unknown>;
}

export class Workflow {
	constructor(workflow: Prisma.JsonValue) {
		if (typeof workflow === 'object' && workflow !== null) {
			const { nodes, edges } = workflow as Record<string, unknown>;
			this.nodes = Array.isArray(nodes) ? (nodes as WorkflowNode[]) : [];
			this.edges = Array.isArray(edges) ? (edges as WorkflowEdge[]) : [];
		} else {
			this.nodes = [];
			this.edges = [];
		}
	}

	@ApiProperty({ type: [WorkflowNodeEntity] })
	nodes: WorkflowNode[];

	@ApiProperty({ type: [WorkflowEdgeEntity] })
	edges: WorkflowEdge[];
}
