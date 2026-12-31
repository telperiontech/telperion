import { ValidateIf } from 'class-validator';

/**
 * #### Nullable
 *
 * A class-validator decorator for a property that may be `null` but has to be sent: the property's other validators
 * run on everything except `null`. A missing (`undefined`) value still fails them, unlike with `@IsOptional()`, which
 * lets both through, so a client that forgets the field gets an error instead of an unnoticed `undefined`.
 *
 * In a partial body (`PartialType(Dto, { skipNullProperties: false })` of `@nestjs/swagger` or `@nestjs/mapped-types`)
 * the field may be left out as well, and `null` stays allowed only where `@Nullable()` says so.
 *
 * Requires `class-validator` in your project.
 *
 * * * *
 * Example:
 * ```typescript
 * import { Nullable } from '@telperion/nest-pack/validation';
 * import { IsUUID } from 'class-validator';
 *
 * export class MoveTaskDto {
 *   // null: no assignee. Leaving it out is an error
 *   @Nullable()
 *   @IsUUID()
 *   assigneeId!: string | null;
 * }
 * ```
 * * * *
 * @returns A property decorator
 */
export function Nullable(): PropertyDecorator {
  return ValidateIf((_dto, value) => value !== null);
}
