import { Component, createEnvironmentInjector, EnvironmentInjector, inject, provideZonelessChangeDetection, signal, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { provideRouter, Router, type Routes } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { draft, type DraftStore, type StoredDraft } from '@telperion/app-kit/draft';
import { actionSignal } from '@telperion/ng-pack/action-signal';
import { ValidSubmitDirective } from '@telperion/ng-pack/forms';
import { Subject } from 'rxjs';

import { type DraftQuestion, draftQuestion } from './draft-question';
import { DraftDirective } from './draft.directive';
import { Drafts, type DraftsOptions, provideDrafts } from './drafts';

@Component({
  imports: [FormsModule, DraftDirective, ValidSubmitDirective],
  template: `
    <form tngDraft="Note" draftKey="note" [savedBy]="add" (tngValidSubmit)="add.run($event)">
      <input name="text" [ngModel]="''" />
    </form>
  `,
})
class WritingPage {
  readonly answer = new Subject<void>();
  readonly add = actionSignal({ request: () => this.answer });
  readonly draft = viewChild.required(DraftDirective);
  /** A field that saves by itself */
  readonly changed = signal(false);
  readonly saving = signal(false);
  readonly flush = vi.fn();

  constructor() {
    const router = inject(Router);

    this.add.succeeded.subscribe(() => void router.navigateByUrl('/elsewhere'));
    inject(Drafts).add({ label: 'Title', unsaved: this.changed, pending: this.saving, flush: this.flush });
  }
}

@Component({ template: 'Elsewhere' })
class ElsewherePage {}

@Component({ selector: 'tng-spec-panel', template: '', providers: [provideDrafts()] })
class Panel {
  readonly drafts = inject(Drafts);

  constructor() {
    this.drafts.add({ label: 'Panel', unsaved: () => false });
  }
}

@Component({ template: '' })
class Shell {
  readonly question: DraftQuestion = draftQuestion();
}

describe('Drafts', () => {
  const blocked = signal(false);
  const routes: Routes = [
    { path: 'writing', ...Drafts.guard('item'), component: WritingPage },
    { path: 'elsewhere', component: ElsewherePage, canActivate: [() => !blocked()] },
  ];

  async function open(options: DraftsOptions = {}) {
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection(), provideRouter(routes), provideDrafts(options)] });

    const shell = TestBed.createComponent(Shell);
    const { question } = shell.componentInstance;
    const harness = await RouterTestingHarness.create();
    const page = await harness.navigateByUrl('/writing?item=1', WritingPage);
    const router = TestBed.inject(Router);
    // Not `whenStable()`, which waits for the end of a navigation, and so for the answer to the question
    const settle = () => new Promise(resolve => setTimeout(resolve, 30));
    const input = () => harness.routeNativeElement!.querySelector('input')!;
    const type = async (text: string) => {
      input().value = text;
      input().dispatchEvent(new Event('input'));
      await settle();
    };
    const go = async (url: string, info?: string) => {
      void router.navigateByUrl(url, { info });
      await settle();
    };

    await settle();

    return { shell, question, harness, page, router, settle, input, type, go };
  }

  /** Whether the browser would ask before it closes the tab */
  const holdsTab = () => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }));

  beforeEach(() => blocked.set(false));

  it('lets a page be left while nothing is unsaved', async () => {
    const { go, router } = await open();

    expect(holdsTab()).toBe(false);
    await go('/elsewhere');
    expect(router.url).toBe('/elsewhere');
  });

  it('asks about typed text, and stays or leaves as the person says', async () => {
    const { go, router, type, question, settle, input } = await open();

    await type('Hello');
    expect(holdsTab()).toBe(true);
    await go('/elsewhere');
    expect(question()).toEqual(['Note']);
    question.close();
    await settle();
    expect(question()).toBeNull();
    expect(router.url).toBe('/writing?item=1');
    expect(input().value).toBe('Hello');

    await go('/elsewhere');
    question.leave();
    await settle();
    expect(question()).toBeNull();
    expect(router.url).toBe('/elsewhere');
    expect(holdsTab()).toBe(false);
  });

  it('asks when a named query param changes, not for another, and empties a form that stays', async () => {
    const { go, router, type, question, settle, input, page } = await open();

    await type('Hello');
    await go('/writing?item=1&page=2');
    expect(router.url).toBe('/writing?item=1&page=2');
    await go('/writing?item=2');
    expect(question()).toEqual(['Note']);
    question.leave();
    await settle();
    expect(router.url).toBe('/writing?item=2');
    expect(input().value).toBe('');
    expect(page.draft().unsaved()).toBe(false);
  });

  it('keeps the text when another guard stops the navigation the person agreed to', async () => {
    const { go, router, type, question, settle, input, page } = await open();

    blocked.set(true);
    await type('Hello');
    await go('/elsewhere');
    question.leave();
    await settle();
    expect(router.url).toBe('/writing?item=1');
    expect(input().value).toBe('Hello');
    expect(page.draft().unsaved()).toBe(true);
    await go('/elsewhere');
    expect(question()).toEqual(['Note']);
  });

  it('does not ask when the page is left because the save succeeded', async () => {
    const { harness, page, router, type, question, settle } = await open();

    await type('Hello');
    harness.routeNativeElement!.querySelector('form')!.dispatchEvent(new Event('submit'));
    page.answer.complete();
    await settle();
    expect(question()).toBeNull();
    expect(router.url).toBe('/elsewhere');
  });

  it('does not ask for a navigation that drops the text', async () => {
    const { go, router, type } = await open();

    await type('Hello');
    await go('/elsewhere', Drafts.DROP);
    expect(router.url).toBe('/elsewhere');
  });

  it('saves what saves by itself, waits for it, and asks when that did not work', async () => {
    const { go, router, page, question, settle } = await open();

    page.changed.set(true);
    page.flush.mockImplementation(() => page.saving.set(true));
    await go('/elsewhere');
    expect(page.flush).toHaveBeenCalledOnce();
    expect(question()).toBeNull();
    page.saving.set(false);
    await settle();
    expect(question()).toEqual(['Title']);
    question.close();
    await settle();

    await go('/elsewhere');
    page.changed.set(false);
    page.saving.set(false);
    await settle();
    expect(router.url).toBe('/elsewhere');
  });

  it('closes the question and leaves once everything got saved', async () => {
    const { go, router, page, question, settle } = await open({ patience: 0 });

    page.changed.set(true);
    page.saving.set(true);
    await go('/elsewhere');
    expect(question()).toEqual(['Title']);
    page.changed.set(false);
    await settle();
    expect(question()).toBeNull();
    expect(router.url).toBe('/elsewhere');
  });

  it('asks with confirm, or the given question, when no component does', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const { shell, go, router, type } = await open();

    shell.destroy();
    await type('Hello');
    await go('/elsewhere');
    expect(confirm).toHaveBeenCalledExactlyOnceWith('Not saved yet: Note. Leave without saving?');
    expect(router.url).toBe('/writing?item=1');

    TestBed.resetTestingModule();
    confirm.mockClear();

    const other = await open({ ask: () => true });

    other.shell.destroy();
    await other.type('Hello');
    await other.go('/elsewhere');
    expect(other.router.url).toBe('/elsewhere');
    expect(confirm).not.toHaveBeenCalled();
    confirm.mockRestore();
  });

  it('stays when the component that asks is destroyed', async () => {
    const { shell, go, router, type, settle } = await open();

    await type('Hello');
    await go('/elsewhere');
    shell.destroy();
    await settle();
    expect(router.url).toBe('/writing?item=1');
    expect(router.currentNavigation()).toBeNull();
  });

  it('leaves without a question what a store keeps, and drops it from there on request', async () => {
    const kept: Record<string, StoredDraft> = {};
    const store: DraftStore = {
      read: key => kept[key] ?? null,
      write: (key, draft) => {
        delete kept[key];
        Object.assign(kept, draft && { [key]: draft });
      },
    };
    const { go, router, type, question, harness, settle } = await open({ store });

    await type('Hello');
    await go('/elsewhere');
    expect(question()).toBeNull();
    expect(router.url).toBe('/elsewhere');
    expect(kept).toHaveProperty('note');

    await harness.navigateByUrl('/writing?item=1');
    await settle();
    expect(harness.routeNativeElement!.querySelector('input')!.value).toBe('Hello');
    await go('/elsewhere', Drafts.DROP);
    expect(kept).toEqual({});
  });

  it('is a part of the group around it, unless it is told not to be', async () => {
    const { page } = await open();
    const app = TestBed.inject(Drafts);
    const labels = (drafts: Drafts) => {
      const seen: (readonly string[])[] = [];

      drafts.group.entries$.subscribe(entries => seen.push(entries.map(({ label }) => label))).unsubscribe();

      return seen[0];
    };
    const part = (options: DraftsOptions) => createEnvironmentInjector([provideDrafts(options)], TestBed.inject(EnvironmentInjector)).get(Drafts);
    const panel = TestBed.createComponent(Panel);

    expect(page.draft()).toBeDefined();
    expect(labels(panel.componentInstance.drafts)).toEqual(['Panel']);
    expect(labels(app)).toEqual(['Title', 'Note', 'Panel']);
    panel.destroy();
    expect(labels(app)).toEqual(['Title', 'Note']);

    const own = part({ parent: null });
    const below = part({ parent: app.group });

    own.group.add(draft(), { label: 'Own' });
    below.group.add(draft(), { label: 'Below' });
    expect(labels(own)).toEqual(['Own']);
    expect(labels(app)).toEqual(['Title', 'Note', 'Below']);
  });
});
