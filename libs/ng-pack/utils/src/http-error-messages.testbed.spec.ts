import { createEnvironmentInjector, EnvironmentInjector } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { HTTP_ERROR_MESSAGES, mergeHttpErrorMessages, provideHttpErrorMessages } from './http-error-messages';

describe('provideHttpErrorMessages', () => {
  it('provides no defaults without a provider', () => {
    expect(TestBed.inject(HTTP_ERROR_MESSAGES)).toEqual({});
  });

  it('provides the defaults given', () => {
    TestBed.configureTestingModule({ providers: [provideHttpErrorMessages({ offline: 'Offline', statuses: { 403: 'Forbidden' } })] });

    expect(TestBed.inject(HTTP_ERROR_MESSAGES)).toEqual({ offline: 'Offline', statuses: { 403: 'Forbidden' }, codes: {} });
  });

  it('merges a child injector\'s defaults over its parent\'s', () => {
    TestBed.configureTestingModule({ providers: [provideHttpErrorMessages({ offline: 'Offline', fallback: 'Oops', statuses: { 403: 'Forbidden', 404: 'Gone' } })] });

    const child = createEnvironmentInjector([provideHttpErrorMessages({ fallback: 'Try again', statuses: { 404: 'Not here' } })], TestBed.inject(EnvironmentInjector));

    expect(child.get(HTTP_ERROR_MESSAGES)).toEqual({ offline: 'Offline', fallback: 'Try again', statuses: { 403: 'Forbidden', 404: 'Not here' }, codes: {} });
  });
});

describe('mergeHttpErrorMessages', () => {
  it('merges codes and statuses by entry, and replaces the other options only when given', () => {
    expect(mergeHttpErrorMessages(
      { offline: 'Offline', fallback: 'Oops', separator: ', ', codes: { A: 'a', B: 'b' }, statuses: { 403: 'Forbidden' } },
      { fallback: 'Try again', offline: undefined, codes: { B: 'B!' }, statuses: { 409: 'Taken' } },
    )).toEqual({ offline: 'Offline', fallback: 'Try again', separator: ', ', codes: { A: 'a', B: 'B!' }, statuses: { 403: 'Forbidden', 409: 'Taken' } });
  });
});
