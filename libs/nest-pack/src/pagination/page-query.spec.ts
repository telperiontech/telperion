import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';

import { PageQuery } from './page-query';

function toQuery(plain: Record<string, unknown>): PageQuery {
  return plainToInstance(PageQuery, plain);
}

function invalid(plain: Record<string, unknown>): string[] {
  return validateSync(toQuery(plain)).map(error => error.property);
}

describe('PageQuery', () => {
  it('should default page and page size', () => {
    expect(toQuery({})).toMatchObject({ page: 1, pageSize: 25 });
    expect(toQuery({}).search).toBeUndefined();
    expect(invalid({})).toEqual([]);
  });

  it('should convert query strings to numbers', () => {
    expect(toQuery({ page: '3', pageSize: '50', search: 'ada' })).toMatchObject({ page: 3, pageSize: 50, search: 'ada' });
    expect(invalid({ page: '3', pageSize: '50', search: 'ada' })).toEqual([]);
  });

  it('should reject pages below 1 and non-integers', () => {
    expect(invalid({ page: '0' })).toEqual(['page']);
    expect(invalid({ page: '1.5' })).toEqual(['page']);
    expect(invalid({ page: 'abc' })).toEqual(['page']);
  });

  it('should keep the page size between 1 and 100', () => {
    expect(invalid({ pageSize: '0' })).toEqual(['pageSize']);
    expect(invalid({ pageSize: '101' })).toEqual(['pageSize']);
    expect(invalid({ pageSize: '100' })).toEqual([]);
    expect(invalid({ pageSize: '1' })).toEqual([]);
  });

  it('should limit the search to 200 characters of text', () => {
    expect(invalid({ search: 'a'.repeat(200) })).toEqual([]);
    expect(invalid({ search: 'a'.repeat(201) })).toEqual(['search']);
    expect(invalid({ search: ['a', 'b'] })).toEqual(['search']);
  });

  describe('skipTake', () => {
    it('should skip the rows of the earlier pages', () => {
      expect(PageQuery.skipTake({ page: 1, pageSize: 25 })).toEqual({ skip: 0, take: 25 });
      expect(PageQuery.skipTake({ page: 3, pageSize: 10 })).toEqual({ skip: 20, take: 10 });
    });
  });

  describe('likePattern', () => {
    it('should wrap the search in wildcards', () => {
      expect(PageQuery.likePattern('ada')).toBe('%ada%');
      expect(PageQuery.likePattern('')).toBe('%%');
    });

    it('should escape backslashes and wildcards', () => {
      expect(PageQuery.likePattern('50%_off')).toBe('%50\\%\\_off%');
      expect(PageQuery.likePattern('a\\b')).toBe('%a\\\\b%');
      expect(PageQuery.likePattern('\\%')).toBe('%\\\\\\%%');
    });
  });
});
