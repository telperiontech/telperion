import { describeErrorCode, type ErrorCodeMessages } from './describe-error-code';

describe('describeErrorCode', () => {
  const codes: ErrorCodeMessages = {
    MEETING_ENDED: 'This meeting has ended.',
    MEETING_NOT_OPEN: ({ opensAt }) => `This meeting opens at ${opensAt}.`,
  };

  it('words a known code, as a text or from the body', () => {
    expect(describeErrorCode({ code: 'MEETING_ENDED' }, codes)).toBe('This meeting has ended.');
    expect(describeErrorCode({ code: 'MEETING_NOT_OPEN', opensAt: '10:00' }, codes)).toBe('This meeting opens at 10:00.');
  });

  it('gives the fallback for a body without a known code', () => {
    expect(describeErrorCode({ code: 'GONE' }, codes, 'Cannot join')).toBe('Cannot join');
    expect(describeErrorCode({ code: null }, codes, '')).toBe('');
    expect(describeErrorCode({}, codes, 'none')).toBe('none');
    expect(describeErrorCode(null, codes, 'none')).toBe('none');
    expect(describeErrorCode(undefined, codes, 'none')).toBe('none');
  });

  it('gives undefined without a fallback', () => {
    expect(describeErrorCode({ code: 'GONE' }, codes)).toBeUndefined();
    expect(describeErrorCode(null, codes)).toBeUndefined();
  });

  it('ignores codes that only the prototype has, and codes that are not strings', () => {
    expect(describeErrorCode({ code: 'toString' }, codes)).toBeUndefined();
    expect(describeErrorCode({ code: 404 }, { 404: 'number' })).toBeUndefined();
  });

  it('passes the whole body to a message function', () => {
    const body = { code: 'LIMIT', limit: 10, scope: 'members' };

    expect(describeErrorCode(body, { LIMIT: ({ limit, scope }) => `${limit} ${scope}` })).toBe('10 members');
  });
});
