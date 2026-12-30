import { Component, Injector } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { queryParam } from './query-param';
import { routeParam } from './route-param';

@Component({ template: '{{ id() }}|{{ tab() }}' })
class Page {
  readonly id = routeParam('id');
  readonly tab = queryParam('tab');
}

describe('routeParam and queryParam', () => {
  async function setup(url: string) {
    TestBed.configureTestingModule({
      providers: [provideRouter([{ path: 'meetings/:id', component: Page }, { path: 'meetings', component: Page }])],
    });

    const harness = await RouterTestingHarness.create();
    const page = await harness.navigateByUrl(url, Page);

    return { harness, page };
  }

  it('reads the parameters of the current route', async () => {
    const { page } = await setup('/meetings/42?tab=members');

    expect(page.id()).toBe('42');
    expect(page.tab()).toBe('members');
  });

  it('reads missing parameters as an empty string', async () => {
    const { page } = await setup('/meetings');

    expect(page.id()).toBe('');
    expect(page.tab()).toBe('');
  });

  it('follows the route when the component is reused', async () => {
    const { harness, page } = await setup('/meetings/1');
    const next = await harness.navigateByUrl('/meetings/2?tab=agenda', Page);

    expect(next).toBe(page);
    expect(page.id()).toBe('2');
    expect(page.tab()).toBe('agenda');
    expect(harness.routeNativeElement?.textContent).toBe('2|agenda');
  });

  it('takes an injector outside an injection context', async () => {
    const { harness, page } = await setup('/meetings/7?tab=notes');
    const injector = harness.routeDebugElement?.injector ?? TestBed.inject(Injector);

    expect(routeParam('id', { injector })()).toBe(page.id());
    expect(queryParam('tab', { injector })()).toBe('notes');
    await TestBed.inject(Router).navigateByUrl('/meetings/8?tab=x');
    expect(page.id()).toBe('8');
  });

  it('sets a query parameter and leaves the rest of the address alone', async () => {
    const { page } = await setup('/meetings/42?tab=members&page=2#top');
    const router = TestBed.inject(Router);

    expect(await page.tab.set('a&b')).toBe(true);
    expect(page.tab()).toBe('a&b');
    expect(router.url).toBe('/meetings/42?tab=a%26b&page=2#top');
    await page.tab.set('');
    expect(router.url).toBe('/meetings/42?page=2#top');
    await page.tab.set('x', { replaceUrl: true });
    await page.tab.set(null);
    expect(page.tab()).toBe('');
  });
});
