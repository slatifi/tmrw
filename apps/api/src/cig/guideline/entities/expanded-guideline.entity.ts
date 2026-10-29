import { Contribution, Prisma, Recommendation, Transition } from '@prisma/client';
import { Exclude } from 'class-transformer';

export class ExpandedGuideline {
	constructor(partial: Partial<ExpandedGuideline>) {
		Object.assign(this, partial);
	}

	id: number;
	title: string;
	description: string | null;
	snomedCode: string | null;
	createdAt: Date;
	updatedAt: Date;
	public: boolean;
	userId: string;

	@Exclude()
	workflow: Prisma.JsonValue;

	recommendations: (Recommendation & {
		contributions: (Contribution & {
			transition: Transition;
		})[];
	})[];
}
