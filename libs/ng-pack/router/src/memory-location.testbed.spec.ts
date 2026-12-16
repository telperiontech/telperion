import { Location, type LocationChangeEvent } from '@angular/common';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { MemoryPlatformLocation, provideMemoryLocation } from './memory-location';

@Component({ template: 'page' })
class Page {}

describe('MemoryPlatformLocation', () => {
  function events(location: MemoryPlatformLocation) {
    const seen: LocationChangeEvent[] = [];

    location.onPopState(event => seen.push(event));
    location.onHashChange(event => seen.push(event));

    return seen;
  }

  it('starts at the URL it is given, split as the browser splits it', () => {
    const location = new MemoryPlatformLocation('/meetings/42?tab=members#notes');

    expect(location.pathname).toBe('/meetings/42');
    expect(location.search).toBe('?tab=members');
    expect(location.hash).toBe('#notes');
    expect(location.href).toBe('/meetings/42?tab=members#notes');
  });

  it('starts at / by default', () => {
    expect(new MemoryPlatformLocation().pathname).toBe('/');
  });

  it('moves back and forward with a popstate carrying the entry state', () => {
    const location = new MemoryPlatformLocation('/a');
    const seen = events(location);

    location.pushState({ id: 1 }, '', '/b');
    location.back();
    expect(location.pathname).toBe('/a');

    location.forward();
    expect(location.pathname).toBe('/b');
    expect(location.getState()).toEqual({ id: 1 });
    expect(seen).toEqual([
      { type: 'popstate', state: null },
      { type: 'popstate', state: { id: 1 } },
    ]);
  });

  it('tells nothing on push and replace, as the browser does', () => {
    const location = new MemoryPlatformLocation('/a');
    const seen = events(location);

    location.pushState(null, '', '/b#x');
    location.replaceState(null, '', '/c#y');

    expect(seen).toEqual([]);
  });

  it('stays put at the ends of the history, without events', () => {
    const location = new MemoryPlatformLocation('/a');
    const seen = events(location);

    location.back();
    location.forward();
    location.historyGo(5);

    expect(location.pathname).toBe('/a');
    expect(seen).toEqual([]);
  });

  it('adds a hashchange when the hash differs', () => {
    const location = new MemoryPlatformLocation('/a#one');
    const seen = events(location);

    location.pushState(null, '', '/a#two');
    location.back();

    expect(seen.map(({ type }) => type)).toEqual(['popstate', 'hashchange']);
  });

  it('drops the entries after the current one on push, keeps them on replace', () => {
    const location = new MemoryPlatformLocation('/a');

    location.pushState(null, '', '/b');
    location.pushState(null, '', '/c');
    location.back();
    location.replaceState(null, '', '/b2');
    location.forward();
    expect(location.pathname).toBe('/c');

    location.back();
    location.pushState(null, '', '/d');
    location.forward();
    expect(location.pathname).toBe('/d');
  });

  it('stops calling a listener once it is removed', () => {
    const location = new MemoryPlatformLocation('/a');
    const seen: LocationChangeEvent[] = [];
    const remove = location.onPopState(event => seen.push(event));

    location.pushState(null, '', '/b');
    remove();
    location.back();

    expect(seen).toEqual([]);
  });
});

describe('provideMemoryLocation', () => {
  async function setup(url?: string) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: '', component: Page },
          { path: 'settings', component: Page },
          { path: 'meetings/:id', component: Page },
        ]),
        provideMemoryLocation({ url }),
      ],
    });

    const harness = await RouterTestingHarness.create();
    const router = TestBed.inject(Router);

    // what bootstrapping does: the first navigation, and listening to the location's popstate
    router.initialNavigation();
    await harness.fixture.whenStable();

    return { harness, router, location: TestBed.inject(Location) };
  }

  it('starts the router at the given URL', async () => {
    const { router } = await setup('/settings?tab=general');

    expect(router.url).toBe('/settings?tab=general');
  });

  it('navigates without touching the address bar', async () => {
    const before = window.location.href;
    const { harness, location } = await setup();

    await harness.navigateByUrl('/meetings/1');
    await harness.navigateByUrl('/meetings/2');

    expect(location.path()).toBe('/meetings/2');
    expect(window.location.href).toBe(before);
  });

  it('goes back through the router with Location.back()', async () => {
    const { harness, router, location } = await setup();

    await harness.navigateByUrl('/meetings/1');
    await harness.navigateByUrl('/settings');
    location.back();
    await new Promise(resolve => setTimeout(resolve));
    await harness.fixture.whenStable();

    expect(router.url).toBe('/meetings/1');
  });
});
