import { HttpErrorResponse } from '@angular/common/http';
import { createEnvironmentInjector, EnvironmentInjector, Injector } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { errorOf } from '@telperion/js-utils/error';

import { DescribeErrorPipe } from './describe-error.pipe';
import { errorDescriber, type ErrorMessageOptions, provideErrorMessages } from './error-messages';
import { httpErrors } from './http-errors';

const refusal = (status: number, error: unknown = null) => new HttpErrorResponse({ status, statusText: 'Refused', error });

describe('errorDescriber', () => {
  const describer = (options?: ErrorMessageOptions) => errorDescriber(options, TestBed.inject(Injector));

  it('says what the error says itself when nothing else is given', () => {
    const describe = describer();

    expect(describe(refusal(404, { message: 'Project not found' }))).toBe('Project not found');
    expect(describe(refusal(0))).toBe('Cannot reach the server');
    expect(describe(new Error('Failed', { cause: new Error('ECONNRESET') }))).toBe('Failed; caused by: ECONNRESET');
    expect(describe('plain')).toBe('plain');
  });

  it('asks its own rules, the app\'s, its fallback, then the app\'s', () => {
    TestBed.configureTestingModule({ providers: [provideErrorMessages({
      errors: [httpErrors({ 403: 'Not allowed.', 409: 'Conflict.' }), errorOf(RangeError, 'Out of range.')],
      fallback: 'Something went wrong.',
    })] });

    const describe = describer({ errors: httpErrors({ 409: 'The name is taken.' }), fallback: 'Could not save.' });

    expect(describe(refusal(409))).toBe('The name is taken.');
    // A general sentence of this place does not hide what the app knows
    expect(describe(refusal(403))).toBe('Not allowed.');
    expect(describe(new RangeError('x'))).toBe('Out of range.');
    expect(describe(refusal(500, { message: 'server text' }))).toBe('Could not save.');
    expect(describer()(refusal(0))).toBe('Something went wrong.');
  });

  it('adds the rules of a child injector to its parent\'s', () => {
    TestBed.configureTestingModule({ providers: [provideErrorMessages({ errors: httpErrors({ 403: 'Not allowed.', 404: 'Gone.' }), fallback: 'Oops.' })] });

    const parent = TestBed.inject(EnvironmentInjector);
    const child = createEnvironmentInjector([provideErrorMessages({ errors: httpErrors({ 404: 'Not here.' }) })], parent);
    const other = createEnvironmentInjector([provideErrorMessages({ fallback: 'Try again.' })], parent);

    expect([403, 404, 500].map(status => errorDescriber({}, child)(refusal(status)))).toEqual(['Not allowed.', 'Not here.', 'Oops.']);
    expect([403, 500].map(status => errorDescriber({}, other)(refusal(status)))).toEqual(['Not allowed.', 'Try again.']);
  });

  it('works in an injector without root', () => {
    expect(errorDescriber({ fallback: 'Oops.' }, Injector.create({ providers: [] }))('x')).toBe('Oops.');
  });
});

describe('DescribeErrorPipe', () => {
  it('words an error by its options and the app\'s', () => {
    TestBed.configureTestingModule({ providers: [provideErrorMessages({ fallback: 'Something went wrong.' })] });

    const pipe = TestBed.runInInjectionContext(() => new DescribeErrorPipe());

    expect(pipe.transform(refusal(409))).toBe('Something went wrong.');
    expect(pipe.transform(refusal(409), { errors: httpErrors({ 409: 'Taken.' }) })).toBe('Taken.');
  });
});
