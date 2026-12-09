import { Trim } from '@telperion/nest-pack/validation';
import { IsNotEmpty, MaxLength } from 'class-validator';

/** The guide's DTO: the name is trimmed before it is validated */
export class CreateProjectDto {
	@Trim()
	@IsNotEmpty()
	@MaxLength(80)
	name!: string;
}
