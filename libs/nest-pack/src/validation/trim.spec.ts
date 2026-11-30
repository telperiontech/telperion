import { plainToInstance } from 'class-transformer';
import { IsEmail, IsNotEmpty, validateSync } from 'class-validator';

import { Trim } from './trim';

class SignUpDto {
  @Trim()
  @IsNotEmpty()
  name!: string;

  @Trim()
  @IsEmail()
  email!: string;

  @Trim()
  note?: unknown;
}

function toDto(plain: Record<string, unknown>): SignUpDto {
  return plainToInstance(SignUpDto, plain);
}

describe('Trim', () => {
  it('should trim strings', () => {
    expect(toDto({ name: '  Ada \n', email: '\tada@example.com ' })).toMatchObject({ name: 'Ada', email: 'ada@example.com' });
  });

  it('should leave other values unchanged', () => {
    const note = [' a '];

    expect(toDto({ note: 42 }).note).toBe(42);
    expect(toDto({ note: null }).note).toBeNull();
    expect(toDto({ note }).note).toEqual([' a ']);
    expect(toDto({}).note).toBeUndefined();
  });

  it('should trim before validation', () => {
    expect(validateSync(toDto({ name: '   ', email: ' ada@example.com ' })).map(error => error.property)).toEqual(['name']);
    expect(validateSync(toDto({ name: ' Ada ', email: ' ada@example.com ' }))).toEqual([]);
  });
});
