import { Component, DOCUMENT, inject, InjectionToken } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, withViewTransitions } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { routeTransitionTypes } from './route-transition-types';

@Component({ template: 'page' })
class Page {}

const DIRECTION = new InjectionToken<string>('direction');

describe('routeTransitionTypes', () => {
  /** A `document.startViewTransition` that runs the update at once and records the types of each transition */
  function fakeViewTransitions(): Set<string>[] {
    const transitions: Set<string>[] = [];

    TestBed.inject(DOCUMENT).startViewTransition = ((update: () => Promise<void>) => {
      const types = new Set<string>();
      transitions.push(types);
      void update();

      return { types, ready: Promise.resolve(), finished: Promise.resolve(), updateCallbackDone: Promise.resolve() };
    }) as unknown as Document['startViewTransition'];

    return transitions;
  }

  async function setup() {
    TestBed.configureTestingModule({
      providers: [
        { provide: DIRECTION, useValue: 'forward' },
        provideRouter(
          [
            { path: '', component: Page },
            { path: 'settings', component: Page },
            { path: 'meetings', children: [{ path: ':id', component: Page }] },
          ],
          withViewTransitions(
            routeTransitionTypes({
              '>settings': () => ['open'],
              'settings>': () => ['close', 'slow'],
              '>meetings/:id': () => [inject(DIRECTION)],
            }),
          ),
        ),
      ],
    });

    const transitions = fakeViewTransitions();
    const harness = await RouterTestingHarness.create('/');

    return { harness, transitions, router: TestBed.inject(Router) };
  }

  afterEach(() => {
    delete (TestBed.inject(DOCUMENT) as Partial<Document>).startViewTransition;
  });

  it('gives a navigation the types of its from>to routes', async () => {
    const { harness, transitions } = await setup();

    await harness.navigateByUrl('/settings');
    await harness.navigateByUrl('/');

    expect(transitions.slice(-2).map(types => [...types])).toEqual([['open'], ['close', 'slow']]);
  });

  it('keys child routes by their full pattern and runs the types in an injection context', async () => {
    const { harness, transitions } = await setup();

    await harness.navigateByUrl('/meetings/42');

    expect([...transitions.at(-1)!]).toEqual(['forward']);
  });

  it('gives a navigation between routes it does not list no types', async () => {
    const { harness, transitions } = await setup();

    await harness.navigateByUrl('/settings');
    await harness.navigateByUrl('/meetings/1');

    expect([...transitions.at(-1)!]).toEqual([]);
  });

  it('passes the other options of withViewTransitions on', () => {
    expect(routeTransitionTypes({}, { skipInitialTransition: true }).skipInitialTransition).toBe(true);
  });
});
