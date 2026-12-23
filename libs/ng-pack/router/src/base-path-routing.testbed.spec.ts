import { PlatformLocation } from '@angular/common';
import { Component, type EnvironmentProviders } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NavigationSkipped, NavigationSkippedCode, provideRouter, Router } from '@angular/router';

import { provideBasePathRouting } from './base-path-routing';
import { MemoryPlatformLocation } from './memory-location';

@Component({ template: 'page' })
class Page {}

@Component({ template: 'not found' })
class NotFound {}

/** The router hears a `popstate` a task later */
const flush = () => new Promise<void>(resolve => setTimeout(resolve, 5));

describe('provideBasePathRouting', () => {
  async function setup(url: string, providers: EnvironmentProviders[]) {
    const location = new MemoryPlatformLocation(url);

    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: '', pathMatch: 'full', component: Page },
          { path: 'events/:id', component: Page },
          { path: '**', component: NotFound },
        ]),
        ...providers,
        { provide: PlatformLocation, useValue: location },
      ],
    });

    const router = TestBed.inject(Router);
    const skipped: NavigationSkippedCode[] = [];

    router.events.subscribe(event => event instanceof NavigationSkipped && event.code !== undefined && skipped.push(event.code));
    router.initialNavigation();
    await flush();

    const shown = () => router.routerState.snapshot.root.firstChild?.component;

    return { location, router, skipped, shown };
  }

  it('routes below the base path and writes it into the URL', async () => {
    const { location, router, shown } = await setup('/app/calendar/events/1', [provideBasePathRouting('/app/calendar')]);

    expect(router.url).toBe('/events/1');
    expect(shown()).toBe(Page);

    await router.navigateByUrl('/events/2');
    expect(location.pathname).toBe('/app/calendar/events/2');

    location.back();
    await flush();
    expect(router.url).toBe('/events/1');
  });

  it.each(['/app', '/app/calendars', '/', '/other/app/calendar'])('ignores a popstate to %s and leaves the URL alone', async outside => {
    const { location, router, skipped, shown } = await setup(outside, [provideBasePathRouting('/app/calendar')]);

    location.pushState(null, '', '/app/calendar/events/1');
    await router.navigateByUrl('/events/1');
    location.historyGo(-1);
    await flush();

    expect(location.pathname).toBe(outside);
    expect(router.url).toBe('/events/1');
    expect(shown()).toBe(Page);
    expect(skipped).toContain(NavigationSkippedCode.IgnoredByUrlHandlingStrategy);

    location.forward();
    await flush();
    expect(location.pathname).toBe('/app/calendar/events/1');
    expect(shown()).toBe(Page);
  });

  it.each([
    ['a trailing slash', '/app/calendar/', '/app/calendar/events/1'],
    ['characters the browser encodes', '/ürün', '/%C3%BCr%C3%BCn/events/1'],
    ['the root', '/', '/events/1'],
  ])('takes a base path with %s', async (_, basePath, url) => {
    const { router, shown } = await setup(url, [provideBasePathRouting(basePath)]);

    expect(shown()).toBe(Page);
    expect(router.url).toBe('/events/1');
  });
});
