import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';

import { DescribeHttpErrorPipe } from './describe-http-error.pipe';
import { provideHttpErrorMessages } from './http-error-messages';

describe('DescribeHttpErrorPipe', () => {
  const error = new HttpErrorResponse({ status: 409, statusText: 'Conflict', error: { code: 'LAST_OWNER', message: 'last owner' } });
  const pipe = () => TestBed.runInInjectionContext(() => new DescribeHttpErrorPipe());

  it('describes an error as describeHttpError does', () => {
    expect(pipe().transform(error)).toBe('last owner');
  });

  it('passes its options on', () => {
    expect(pipe().transform(error, { codes: { LAST_OWNER: 'Keep one owner.' } })).toBe('Keep one owner.');
  });

  it('starts from the app defaults, under its own options', () => {
    TestBed.configureTestingModule({ providers: [provideHttpErrorMessages({ fallback: 'Something went wrong.', codes: { LAST_OWNER: 'Keep one owner.' } })] });

    expect(pipe().transform(error)).toBe('Keep one owner.');
    expect(pipe().transform(error, { codes: { LAST_OWNER: 'An owner must stay.' } })).toBe('An owner must stay.');
    expect(pipe().transform(new HttpErrorResponse({ status: 500, error: { message: 'boom' } }))).toBe('Something went wrong.');
  });
});
