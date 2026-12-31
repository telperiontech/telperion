import { Location } from '@angular/common';
import { Component, effect, inject, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, withRouterConfig } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { actionSignal } from '@telperion/ng-pack/action-signal';
import { type Observable, of, Subject, throwError } from 'rxjs';

import { queryDialog } from './query-dialog';

const mayLeave = signal(true);
const asked = vi.fn<() => boolean | Observable<boolean>>();

@Component({ template: '' })
class Page {
  readonly save = actionSignal({ request: (ok: boolean) => (ok ? of('saved') : throwError(() => new Error('no'))) });
  readonly item = queryDialog('item', { action: this.save });
  readonly share = queryDialog('share');
  readonly location = inject(Location);
}

describe('queryDialog', () => {
  async function setup(url = '/items?tab=all#top') {
    mayLeave.set(true);
    asked.mockReset().mockImplementation(() => mayLeave());
    TestBed.configureTestingModule({
      providers: [provideRouter(
        [{ path: 'items', component: Page, canDeactivate: [asked], runGuardsAndResolvers: 'always' }, { path: '**', component: Page }],
        withRouterConfig({ canceledNavigationResolution: 'computed' }),
      )],
    });

    // The harness does not make the router follow the history, as an app's first navigation does
    TestBed.inject(Router).setUpLocationChangeListener();

    const harness = await RouterTestingHarness.create('/start');
    const page = await harness.navigateByUrl(url, Page);
    // Longer than the task the browser takes for a step in the history
    const settle = async () => {
      await new Promise(resolve => setTimeout(resolve, 20));
      await harness.fixture.whenStable();
    };

    return { page, settle, url: () => TestBed.inject(Router).url, navigate: (to: string) => harness.navigateByUrl(to) };
  }

  it('opens with a history entry and keeps the rest of the address', async () => {
    const { page, settle, url } = await setup();

    expect(page.item()).toBeNull();
    page.item.open('42');
    await settle();
    expect(page.item()).toBe('42');
    expect(page.item.shown()).toBe('42');
    expect(url()).toBe('/items?tab=all&item=42#top');
    page.location.back();
    await settle();
    expect(page.item()).toBeNull();
    expect(url()).toBe('/items?tab=all#top');
  });

  it('takes its history entry back when it closes', async () => {
    const { page, settle, url } = await setup();

    page.item.open('42');
    await settle();
    page.item.open('43');
    await settle();
    expect(page.item()).toBe('43');
    page.item.close();
    // Until the router is done
    expect(page.item()).toBe('43');
    expect(page.item.shown()).toBe('43');
    await settle();
    expect(page.item()).toBeNull();
    expect(page.item.shown()).toBeNull();
    expect(url()).toBe('/items?tab=all#top');
    page.location.back();
    await settle();
    expect(url()).toBe('/start');
  });

  it('only takes the parameter out when the page was opened with it', async () => {
    const { page, settle, url } = await setup('/items?item=42');

    expect(page.item()).toBe('42');
    page.item.close();
    await settle();
    expect(url()).toBe('/items');
    page.location.back();
    await settle();
    expect(url()).toBe('/start');
  });

  it('stays as it is when the route refuses to close it', async () => {
    const { page, settle, url } = await setup();

    page.item.open('42');
    await settle();
    page.save.run(false);

    const seen: unknown[] = [];

    TestBed.runInInjectionContext(() => effect(() => seen.push([page.item(), page.item.shown()])));
    await settle();
    mayLeave.set(false);
    page.item.close();
    await settle();
    expect(seen).toEqual([['42', '42']]);
    // It was not opened again, which would reset its action
    expect(page.save.error()).toBeTruthy();
    expect(url()).toContain('item=42');
    mayLeave.set(true);
    page.item.close();
    await settle();
    expect(url()).toBe('/items?tab=all#top');
  });

  it('does nothing when it is closed twice, or after Back', async () => {
    const { page, settle, url } = await setup();

    page.item.close();
    await settle();
    expect(url()).toBe('/items?tab=all#top');
    page.item.open('42');
    await settle();
    page.item.close();
    page.item.close();
    await settle();
    page.item.close();
    await settle();
    expect(url()).toBe('/items?tab=all#top');
  });

  it('opens right after a close, also after that of another dialog', async () => {
    const { page, settle, url } = await setup();

    page.item.open('42');
    await settle();
    page.item.close();
    page.item.open('43');
    await settle();
    expect(page.item()).toBe('43');
    page.item.close();
    page.share.open('x');
    await settle();
    expect(url()).toBe('/items?tab=all&share=x#top');
    page.share.close();
    await settle();
    expect(url()).toBe('/items?tab=all#top');
  });

  it('closes one dialog above another', async () => {
    const { page, settle, url } = await setup();

    page.item.open('42');
    await settle();
    page.share.open('42');
    await settle();
    expect(url()).toBe('/items?tab=all&item=42&share=42#top');
    page.share.close();
    await settle();
    expect(page.item()).toBe('42');
    expect(page.share()).toBeNull();
    page.item.close();
    await settle();
    expect(url()).toBe('/items?tab=all#top');
  });

  it('closes after a success of its action, and forgets an old error when a link opens it', async () => {
    const { page, settle, navigate } = await setup();

    page.item.open('42');
    await settle();
    page.save.run(false);
    expect(page.item()).toBe('42');
    expect(page.save.error()).toBeTruthy();
    page.item.close();
    await settle();
    await navigate('/items?item=43');
    expect(page.save.error()).toBeFalsy();
    page.save.run(true);
    await settle();
    expect(page.item()).toBeNull();
  });

  it('closes after the next success when the route refused the first', async () => {
    const { page, settle } = await setup();

    page.item.open('42');
    await settle();
    mayLeave.set(false);
    page.save.run(true);
    await settle();
    expect(page.item()).toBe('42');
    mayLeave.set(true);
    page.save.run(true);
    await settle();
    expect(page.item()).toBeNull();
  });

  it('asks the route once, however often it is closed meanwhile', async () => {
    const { page, settle, url } = await setup();
    const answers = new Subject<boolean>();

    page.item.open('42');
    await settle();
    asked.mockClear();
    asked.mockReturnValue(answers);
    page.item.close();
    page.item.close();
    await new Promise(resolve => setTimeout(resolve, 20));
    page.item.close();
    expect(asked).toHaveBeenCalledOnce();
    expect(page.item()).toBe('42');
    answers.next(true);
    await settle();
    expect(asked).toHaveBeenCalledOnce();
    expect(page.item()).toBeNull();
    expect(url()).toBe('/items?tab=all#top');
  });
});
