import { PartialType } from '@nestjs/swagger';
import { plainToInstance } from 'class-transformer';
import { IsInt, IsUUID, Min, validateSync } from 'class-validator';

import { Nullable } from './nullable';

class TaskDto {
  @Nullable()
  @IsUUID()
  assigneeId!: string | null;

  @Nullable()
  @IsInt()
  @Min(0)
  estimate!: number | null;

  @IsInt()
  position!: number;
}

class PartialTaskDto extends PartialType(TaskDto, { skipNullProperties: false }) {}

const ID = '0b6f4b0e-6a57-4c39-9a52-0f2f3c1d7e11';
const invalid = (dto: new () => object, plain: object) => validateSync(plainToInstance(dto, plain)).map(({ property }) => property);

describe('Nullable', () => {
  it('should let null through', () => {
    expect(invalid(TaskDto, { assigneeId: null, estimate: null, position: 1 })).toEqual([]);
  });

  it('should run the other validators on a value', () => {
    expect(invalid(TaskDto, { assigneeId: ID, estimate: 3, position: 1 })).toEqual([]);
    expect(invalid(TaskDto, { assigneeId: 'me', estimate: -1, position: 1 })).toEqual(['assigneeId', 'estimate']);
    expect(invalid(TaskDto, { assigneeId: '', estimate: 0, position: 1 })).toEqual(['assigneeId']);
  });

  it('should not let a missing value through', () => {
    expect(invalid(TaskDto, { position: 1 })).toEqual(['assigneeId', 'estimate']);
  });

  it('should let a field of a partial body be missing, and null only where it is nullable', () => {
    expect(invalid(PartialTaskDto, {})).toEqual([]);
    expect(invalid(PartialTaskDto, { assigneeId: null, position: null })).toEqual(['position']);
    expect(invalid(PartialTaskDto, { assigneeId: 'me' })).toEqual(['assigneeId']);
  });
});
