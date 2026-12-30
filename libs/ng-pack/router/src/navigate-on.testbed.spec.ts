import { Component, ErrorHandler } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Subject } from 'rxjs';

import { navigateOn, type NavigationTarget } from './navigate-on';

const targets = new Subject<NavigationTarget>();

@Component({ template: '' })
class Page {
  readonly leaving = navigateOn(targets);
}

@Component({ template: '' })
class Other {}

describe('navigateOn', () => {
  const handleError = vi.fn();
  const broken = new Error('broken');

  async function setup() {
    handleError.mockClear();
    TestBed.configureTestingModule({
      rethrowApplicationErrors: false,
      providers: [
        { provide: ErrorHandler, useValue: { handleError } },
        provideRouter([
          { path: 'projects/new', component: Page },
          { path: 'broken', component: Other, resolve: { data: () => { throw broken; } } },
          { path: '**', component: Other },
        ]),
      ],
    });

    const harness = await RouterTestingHarness.create();
    const page = await harness.navigateByUrl('/projects/new', Page);
    const router = TestBed.inject(Router);

    return { page, router, settle: () => new Promise(resolve => setTimeout(resolve)) };
  }

  it.each<[string, NavigationTarget | (() => NavigationTarget), string]>([
    ['an address', '/a;x=1?tab=new#end', '/a;x=1?tab=new#end'],
    ['an address from the route', '../b?tab=new#end', '/projects/b?tab=new#end'],
    ['only a query', '?tab=new', '/projects/new?tab=new'],
    ['commands from the route', ['..', 42], '/projects/42'],
    ['a UrlTree', () => TestBed.inject(Router).parseUrl('/c?x=1'), '/c?x=1'],
    ['commands with options', { to: ['/d'], queryParams: { x: 1 } }, '/d?x=1'],
    ['an address with options', { to: '/e', replaceUrl: true }, '/e'],
  ])('goes to %s', async (_, target, url) => {
    const { router, settle } = await setup();

    targets.next(typeof target === 'function' ? target() : target);
    await settle();
    expect(router.url).toBe(url);
  });

  it('says while it navigates', async () => {
    const { page, settle } = await setup();

    expect(page.leaving()).toBe(false);
    targets.next('?a=1');
    expect(page.leaving()).toBe(true);
    await settle();
    expect(page.leaving()).toBe(false);
  });

  it('lets the latest target win', async () => {
    const { page, router, settle } = await setup();

    targets.next('/first');
    targets.next('?second=1');
    await settle();
    expect(router.url).toBe('/projects/new?second=1');
    expect(page.leaving()).toBe(false);
  });

  it('reports a failed navigation and follows the next target', async () => {
    const { page, router, settle } = await setup();

    targets.next('/broken');
    await settle();
    expect(handleError).toHaveBeenCalledWith(broken);
    expect(page.leaving()).toBe(false);
    targets.next('/next');
    await settle();
    expect(router.url).toBe('/next');
  });

  it('stops with the component', async () => {
    const { settle } = await setup();

    expect(targets.observed).toBe(true);
    targets.next('/other');
    await settle();
    expect(targets.observed).toBe(false);
  });
});
