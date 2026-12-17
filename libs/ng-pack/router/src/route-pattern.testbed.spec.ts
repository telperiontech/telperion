import { Component, Injector } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { routePattern, routePatternOf } from './route-pattern';

@Component({ template: '' })
class Page {}

describe('routePattern', () => {
  async function setup() {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: '', component: Page },
          { path: 'meetings', children: [{ path: '', component: Page }, { path: ':id', component: Page }] },
          { path: 'teams/:team/members/:member', component: Page },
        ]),
      ],
    });

    const harness = await RouterTestingHarness.create();
    const pattern = TestBed.runInInjectionContext(() => routePattern());

    return { harness, pattern };
  }

  it('reads / before a navigation and for the empty route', async () => {
    const { harness, pattern } = await setup();

    expect(pattern()).toBe('/');
    await harness.navigateByUrl('/');
    expect(pattern()).toBe('/');
  });

  it('reads the route pattern without parameter values, query or fragment', async () => {
    const { harness, pattern } = await setup();

    await harness.navigateByUrl('/meetings/42?tab=notes#agenda');
    expect(pattern()).toBe('/meetings/:id');
    await harness.navigateByUrl('/meetings');
    expect(pattern()).toBe('/meetings');
    await harness.navigateByUrl('/teams/7/members/alice');
    expect(pattern()).toBe('/teams/:team/members/:member');
  });

  it('takes an injector outside an injection context', async () => {
    await setup();

    const pattern = routePattern({ injector: TestBed.inject(Injector) });

    await TestBed.inject(Router).navigateByUrl('/meetings/1');
    expect(pattern()).toBe('/meetings/:id');
  });
});

describe('routePatternOf', () => {
  it('joins the paths of the primary routes and leaves out empty ones', () => {
    const leaf = { routeConfig: { path: ':id' }, firstChild: null };
    const root = { routeConfig: null, firstChild: { routeConfig: { path: '' }, firstChild: { routeConfig: { path: 'drops' }, firstChild: leaf } } };

    expect(routePatternOf(root)).toBe('/drops/:id');
    expect(routePatternOf({ routeConfig: null, firstChild: null })).toBe('/');
  });
});
