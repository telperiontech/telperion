import { Transform } from 'class-transformer';

/**
 * #### Trim
 *
 * A class-transformer decorator that trims string values when a plain object becomes a DTO
 * (`plainToInstance`, which `ValidationPipe` runs before validating), so `'  '` fails `@IsNotEmpty()`
 * and `' a@example.com '` passes `@IsEmail()`. Other values (numbers, `null`, arrays, …) pass unchanged.
 *
 * `ValidationPipe` validates the transformed DTO either way; turn on its `transform` option
 * so the handler receives the trimmed values too.
 *
 * Requires `class-transformer` in your project.
 *
 * * * *
 * Example:
 * ```typescript
 * import { Trim } from '@telperion/nest-pack/validation';
 * import { IsNotEmpty, MaxLength } from 'class-validator';
 *
 * export class CreateProjectDto {
 *   @Trim()
 *   @IsNotEmpty()
 *   @MaxLength(80)
 *   name!: string;
 * }
 *
 * app.useGlobalPipes(new ValidationPipe({ transform: true }));
 * ```
 * * * *
 * @returns A property decorator
 */
export function Trim(): PropertyDecorator {
  return Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value));
}
