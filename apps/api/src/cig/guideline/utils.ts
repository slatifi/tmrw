import { NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { DatabaseService } from '@/database/database.service';
import { Guideline } from './entities/guideline.entity';
import { RecommendationNodeData, WorkflowData } from '@repo/shared-types';

export async function copyGuideline(
	db: DatabaseService,
	id: number,
	userId: string
): Promise<Guideline> {
	const original = await db.guideline.findFirst({
		where: {
			id,
			OR: [{ public: true }, { userId }]
		},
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
	});

	if (!original) {
		throw new NotFoundException(`Guideline with ID ${id} not found`);
	}

	const copiedGuideline = await db.guideline.create({
		data: {
			title: `${original.title} (Copy)`,
			description: original.description,
			snomedCode: original.snomedCode,
			public: false,
			userId,
			recommendations: {
				create: original.recommendations.map((rec) => ({
					action: rec.action,
					actionPrefix: rec.actionPrefix,
					strength: rec.strength,
					contributions: {
						create: rec.contributions.map((contrib) => ({
							value: contrib.value,
							transition: contrib.transition
								? {
										create: {
											property: contrib.transition.property,
											pre: contrib.transition.pre,
											post: contrib.transition.post,
											derivative: contrib.transition.derivative
										}
									}
								: undefined
						}))
					}
				}))
			}
		},
		include: {
			recommendations: {
				orderBy: { id: 'asc' }
			}
		}
	});

	const recIdMap = new Map<number, number>(
		original.recommendations.map((rec, index) => [
			rec.id,
			copiedGuideline.recommendations[index]?.id
		])
	);

	let workflow = original.workflow as Prisma.InputJsonValue | undefined;
	if (
		original.workflow &&
		typeof original.workflow === 'object' &&
		!Array.isArray(original.workflow)
	) {
		const workflowData = original.workflow as unknown as WorkflowData;
		if (Array.isArray(workflowData.nodes)) {
			workflow = {
				...workflowData,
				nodes: workflowData.nodes.map((node) => {
					if (node.type !== 'recommendation') return node;
					const data = node.data as unknown as RecommendationNodeData;
					const newRecId =
						data?.recommendationId != null
							? (recIdMap.get(data.recommendationId) ?? data.recommendationId)
							: null;
					return {
						...node,
						data: {
							...node.data,
							recommendationId: newRecId
						}
					};
				})
			} as unknown as Prisma.InputJsonValue;
		}
	}

	if (workflow) {
		const updatedGuideline = await db.guideline.update({
			where: { id: copiedGuideline.id },
			data: { workflow }
		});
		return new Guideline(updatedGuideline);
	}

	const { recommendations: _, ...guidelineData } = copiedGuideline;
	return new Guideline(guidelineData);
}
