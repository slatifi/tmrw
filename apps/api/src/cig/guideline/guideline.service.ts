import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { CreateGuidelineDto } from './dto/create-guideline.dto';
import { UpdateGuidelineDto } from './dto/update-guideline.dto';
import { UpdateWorkflowDto } from './dto/update-workflow.dto';
import { DatabaseService } from '@/database/database.service';
import { Guideline } from './entities/guideline.entity';
import { ExpandedGuideline } from './entities/expanded-guideline.entity';
import { copyGuideline } from './utils';
import { Workflow } from './entities/workflow.entity';
import BpmnTranspiler from './transpiler/BpmnTranspiler';
import { WorkflowData } from '@repo/shared-types';

@Injectable()
export class GuidelineService {
	constructor(private readonly db: DatabaseService) {}

	async create(createGuidelineDto: CreateGuidelineDto, userId: string) {
		const guideline = await this.db.guideline.create({
			data: {
				...createGuidelineDto,
				user: {
					connect: {
						id: userId
					}
				}
			}
		});
		return new Guideline(guideline);
	}

	async findAll(userId: string, mine: boolean = true) {
		const where = mine ? { userId } : { OR: [{ public: true }, { userId }] };
		const guidelines = await this.db.guideline.findMany({
			omit: { workflow: true },
			where,
			orderBy: {
				createdAt: 'desc'
			}
		});
		return guidelines.map((guideline) => new Guideline(guideline));
	}

	async findOne(id: number, deep: boolean = false, userId?: string) {
		if (deep && !userId) throw new BadRequestException('User ID is required for deep fetch');

		const deepQuery = {
			where: { id, OR: [{ public: true }, { userId }] },
			omit: { workflow: true },
			include: {
				recommendations: {
					include: {
						contributions: {
							include: {
								transition: true
							}
						}
					}
				}
			}
		};

		if (deep) {
			const guideline = await this.db.guideline.findFirst(deepQuery);
			if (!guideline) throw new NotFoundException(`Guideline with ID ${id} not found`);
			return new ExpandedGuideline(guideline as ExpandedGuideline);
		} else {
			const guideline = await this.db.guideline.findUnique({
				where: { id, userId },
				omit: { workflow: true }
			});
			if (!guideline) throw new NotFoundException(`Guideline with ID ${id} not found`);
			return new Guideline(guideline);
		}
	}

	async copy(id: number, userId: string) {
		return await copyGuideline(this.db, id, userId);
	}

	async update(id: number, updateGuidelineDto: UpdateGuidelineDto) {
		const updatedGuideline = await this.db.guideline.update({
			where: { id },
			data: updateGuidelineDto
		});

		if (!updatedGuideline) throw new NotFoundException(`Guideline with ID ${id} not found`);
		return new Guideline(updatedGuideline);
	}

	async remove(id: number) {
		return await this.db.guideline.delete({
			where: { id }
		});
	}

	async getWorkflow(id: number, userId: string) {
		const guideline = await this.db.guideline.findFirst({
			where: { id, OR: [{ public: true }, { userId }] },
			select: { workflow: true }
		});

		if (!guideline) throw new NotFoundException(`Guideline with ID ${id} not found`);
		return new Workflow(guideline.workflow as unknown as Prisma.JsonValue);
	}

	async updateWorkflow(id: number, workflowDto: UpdateWorkflowDto) {
		const updated = await this.db.guideline.update({
			where: { id },
			data: { workflow: workflowDto as unknown as Prisma.InputJsonValue },
			select: { workflow: true }
		});

		if (!updated) throw new NotFoundException(`Guideline with ID ${id} not found`);
		return new Workflow(updated.workflow as unknown as Prisma.JsonValue);
	}

	async exportBpmn(id: number, userId: string) {
		const guideline = await this.db.guideline.findFirst({
			where: { id, OR: [{ public: true }, { userId }] },
			select: { workflow: true, title: true }
		});

		if (!guideline) throw new NotFoundException(`Guideline with ID ${id} not found`);

		const transpiler = new BpmnTranspiler(
			guideline.title,
			id.toString(),
			guideline.workflow as unknown as WorkflowData
		);

		return BpmnTranspiler.filesToZip(guideline.title, await transpiler.transpile());
	}
}
