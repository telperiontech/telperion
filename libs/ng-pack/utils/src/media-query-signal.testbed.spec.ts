import { Injector, runInInjectionContext, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { mediaQuerySignal } from './media-query-signal';

describe('mediaQuerySignal', () => {
  afterEach(() => vi.unstubAllGlobals());

  function setup() {
    const medias = {
      wide: Object.assign(new EventTarget(), { matches: true }),
      dark: Object.assign(new EventTarget(), { matches: false }),
    };

    vi.stubGlobal('matchMedia', (query: 'wide' | 'dark') => medias[query]);

    return (query: 'wide' | 'dark', matches: boolean) =>
      Object.assign(medias[query], { matches }).dispatchEvent(new Event('change'));
  }

  it('answers at once and follows the changes', () => {
    const change = setup();
    const wide = TestBed.runInInjectionContext(() => mediaQuerySignal('wide'));

    expect(wide()).toBe(true);
    TestBed.tick();
    change('wide', false);
    expect(wide()).toBe(false);
  });

  it('follows a query given as a signal, without a wrong answer in between', () => {
    const change = setup();
    const query = signal<'wide' | 'dark'>('wide');
    const matches = mediaQuerySignal(query, { injector: TestBed.inject(Injector) });

    TestBed.tick();
    query.set('dark');
    expect(matches()).toBe(false);
    TestBed.tick();
    change('wide', false);
    change('dark', true);
    expect(matches()).toBe(true);
  });

  it('answers with the fallback where nothing can be asked', () => {
    vi.stubGlobal('matchMedia', undefined);
    runInInjectionContext(TestBed.inject(Injector), () => {
      expect(mediaQuerySignal('wide')()).toBe(false);
      expect(mediaQuerySignal('wide', { fallback: true })()).toBe(true);
    });
  });
});
