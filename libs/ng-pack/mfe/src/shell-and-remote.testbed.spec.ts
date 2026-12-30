import { Component, inject, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, RouterLink, RouterOutlet } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import type { DraftGroup } from '@telperion/app-kit/draft';
import { Drafts, provideDrafts } from '@telperion/ng-pack/draft';

import { createNgMfe } from './create-ng-mfe';
import { MfeOutletComponent } from './mfe-outlet.component';
import { provideMfeOutlet } from './provide-mfe-outlet';

/** An Angular shell and an Angular remote on one address bar, with what is unsaved asked about once */
describe('an Angular shell with an Angular remote', () => {
  const asked = vi.fn<(labels: readonly string[]) => boolean>();
  const unsaved = signal(false);
  const isPage = vi.fn(({ pathname }: URL) => !pathname.startsWith('/files/'));

  @Component({ template: 'day <a href="/mail">Mail</a>' })
  class Day {
    constructor() {
      inject(Drafts).add({ label: 'Note', unsaved });
    }
  }

  @Component({ template: 'month' })
  class Month {}

  @Component({ selector: 'tng-test-remote', imports: [RouterOutlet, RouterLink], template: '<a routerLink="/month">Month</a> <router-outlet />' })
  class Remote {}

  const bootstrap = createNgMfe<{ drafts: DraftGroup }>(Remote, ({ context }) => ({
    providers: [
      provideRouter([
        { path: 'day/:day', ...Drafts.guard(), component: Day },
        { path: 'month', component: Month },
      ]),
      provideDrafts({ parent: context.drafts }),
    ],
  }));

  @Component({ imports: [MfeOutletComponent], template: '<tng-mfe-outlet remote="calendar" path="calendar" />' })
  class CalendarPage {}

  @Component({ template: 'mail' })
  class Mail {}

  beforeEach(() => {
    asked.mockReset();
    unsaved.set(false);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          // The guard on the route around the remote: that of the wildcard changes with every address below
          { path: 'calendar', ...Drafts.guard(), children: [{ path: '**', component: CalendarPage }] },
          { path: 'mail', component: Mail },
        ]),
        provideDrafts({ ask: asked }),
        provideMfeOutlet(() => {
          const drafts = inject(Drafts).group;

          return { load: () => ({ bootstrap }), contexts: { 1: () => ({ drafts }) }, isPage };
        }),
      ],
    });
  });

  async function start(url: string, text: string) {
    const harness = await RouterTestingHarness.create(url);
    const page = harness.fixture.nativeElement as HTMLElement;
    const shows = (expected: string) => vi.waitFor(() => expect(page.textContent).toContain(expected));

    await shows(text);

    return {
      router: TestBed.inject(Router),
      shows,
      click: (name: string) => [...page.querySelectorAll('a')].find(({ textContent }) => textContent === name)!.click(),
    };
  }

  it('shares the address in both directions', async () => {
    const { router, shows, click } = await start('/calendar/day/1', 'day');

    click('Month');
    await shows('month');
    expect(router.url).toBe('/calendar/month');
    await router.navigateByUrl('/calendar/day/2');
    await shows('day');
  });

  it('goes to a page of the shell with a plain link', async () => {
    const { router, shows, click } = await start('/calendar/day/1', 'day');

    click('Mail');
    await shows('mail');
    expect(router.url).toBe('/mail');
    expect(asked).not.toHaveBeenCalled();
  });

  it('asks once when the shell leaves the remote with something unsaved', async () => {
    const { router, shows, click } = await start('/calendar/day/1', 'day');

    unsaved.set(true);
    asked.mockReturnValue(false);
    await expect(router.navigateByUrl('/mail')).resolves.toBe(false);
    expect(asked.mock.calls).toEqual([[['Note']]]);
    await shows('day');

    asked.mockReturnValue(true);
    click('Mail');
    await shows('mail');
    expect(asked).toHaveBeenCalledTimes(2);
  });

  it('asks once when the remote changes its page', async () => {
    const { router, shows, click } = await start('/calendar/day/1', 'day');

    unsaved.set(true);
    asked.mockReturnValue(false);
    click('Month');
    await vi.waitFor(() => expect(asked).toHaveBeenCalledTimes(1));
    expect(router.url).toBe('/calendar/day/1');

    asked.mockReturnValue(true);
    click('Month');
    await shows('month');
    await vi.waitFor(() => expect(router.url).toBe('/calendar/month'));
    expect(asked).toHaveBeenCalledTimes(2);
  });

  it('asks once when the shell goes to another page of the remote, and returns when it may not', async () => {
    const { router } = await start('/calendar/day/1', 'day');

    unsaved.set(true);
    asked.mockReturnValue(false);
    await router.navigateByUrl('/calendar/month');
    await vi.waitFor(() => expect(router.url).toBe('/calendar/day/1'));
    expect(asked).toHaveBeenCalledTimes(1);
  });
});
