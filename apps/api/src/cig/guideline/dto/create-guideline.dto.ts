import { IsSnomedCode } from '@/common/validation/is-snomed-code.decorator';
import { IsOptional, IsString, IsNotEmpty, IsBoolean } from 'class-validator';

export class CreateGuidelineDto {
	@IsString()
	@IsNotEmpty()
	title: string;

	@IsString()
	@IsOptional()
	description?: string;

	@IsString()
	@IsOptional()
	@IsSnomedCode()
	snomedCode?: string | null;

	@IsBoolean()
	@IsOptional()
	public?: boolean;
}
