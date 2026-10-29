import { Guideline as GuidelineModel, Prisma } from '@prisma/client';
import { Exclude } from 'class-transformer';

export class Guideline implements GuidelineModel {
	constructor(partial: Partial<GuidelineModel>) {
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
}
