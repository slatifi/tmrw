import { Type } from 'class-transformer';
import {
	IsString,
	IsNumber,
	IsArray,
	IsOptional,
	ValidateNested,
	IsIn,
	IsObject
} from 'class-validator';
import type { WorkflowData, WorkflowNode, WorkflowEdge, NodeType } from '@repo/shared-types';
import { NODE_TYPES } from '@repo/shared-types';

class WorkflowNodePositionDto {
	@IsNumber()
	x: number;

	@IsNumber()
	y: number;
}

class WorkflowNodeDto implements WorkflowNode {
	@IsString()
	id: string;

	@IsIn([...NODE_TYPES])
	type: NodeType;

	@ValidateNested()
	@Type(() => WorkflowNodePositionDto)
	position: WorkflowNodePositionDto;

	@IsObject()
	data: Record<string, unknown>;
}

class WorkflowEdgeDto implements WorkflowEdge {
	@IsString()
	id: string;

	@IsString()
	source: string;

	@IsString()
	target: string;

	@IsObject()
	@IsOptional()
	data?: Record<string, unknown>;
}

export class UpdateWorkflowDto implements WorkflowData {
	@IsArray()
	@ValidateNested({ each: true })
	@Type(() => WorkflowNodeDto)
	nodes: WorkflowNodeDto[];

	@IsArray()
	@ValidateNested({ each: true })
	@Type(() => WorkflowEdgeDto)
	edges: WorkflowEdgeDto[];
}
