import '@telperion/elements/dialog';

import { NgTemplateOutlet } from '@angular/common';
import { Component, CUSTOM_ELEMENTS_SCHEMA, signal, type Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { provideRouter, Router, RouterOutlet, withRouterConfig } from '@angular/router';
import { DialogDirective, type NativeDialog } from '@telperion/ng-pack/dialog';
import { DraftDirective, draftQuestion, Drafts } from '@telperion/ng-pack/draft';
import { userEvent } from '@vitest/browser/context';

import { provideMemoryLocation } from './memory-location';
import { queryDialog } from './query-dialog';

class WindowPage {
  readonly item = queryDialog('item');
}

const FORM = `
  @if (item.shown(); as id) {
    <form tngDraft="Item"><input name="title" ngModel /><input type="file" /></form>
    <form method="dialog"><button class="done">Done</button></form>
    <button class="close" (click)="item.close()">Close</button>
  }
`;

@Component({
  imports: [DialogDirective, DraftDirective, FormsModule],
  template: '<dialog class="window" [tngDialog]="item">' + FORM + '</dialog>',
})
class NativePage extends WindowPage {}

@Component({
  imports: [DialogDirective, DraftDirective, FormsModule],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  template: '<tp-dialog class="window" [tngDialog]="item">' + FORM + '</tp-dialog>',
})
class ElementPage extends WindowPage {}

@Component({
  imports: [DialogDirective, NgTemplateOutlet, RouterOutlet],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  template: `
    <router-outlet />
    @if (native()) { <dialog class="question" [tngDialog]="question"><ng-container [ngTemplateOutlet]="content" /></dialog> }
    @else { <tp-dialog class="question" [tngDialog]="question"><ng-container [ngTemplateOutlet]="content" /></tp-dialog> }

    <ng-template #content>
      @if (question.shown(); as labels) {
        <p>{{ labels.join(', ') }}</p>
        <button class="discard" (click)="question.leave()">Discard</button>
        <button class="keep" (click)="question.close()">Keep editing</button>
      }
    </ng-template>
  `,
})
class App {
  readonly native = signal(true);
  readonly question = draftQuestion();
}

describe.each<[string, Type<WindowPage>]>([['dialog', NativePage], ['tp-dialog', ElementPage]])('closing a queryDialog with a draft, on <%s>', (tag, page) => {
  let app: HTMLElement | undefined;

  afterEach(() => app?.remove());

  /** The page, opened with the address of its window, with typed text in it */
  async function setup() {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'items', ...Drafts.guard('item'), component: page }], withRouterConfig({ canceledNavigationResolution: 'computed' })),
        provideMemoryLocation({ url: '/items' }),
      ],
    });

    const fixture = TestBed.createComponent(App);
    const router = TestBed.inject(Router);
    const root: HTMLElement = fixture.nativeElement;
    const find = <E extends HTMLElement>(selector: string) => root.querySelector<E>(selector)!;
    const innerOf = (element: HTMLElement) => element.shadowRoot?.querySelector('dialog') ?? (element as HTMLDialogElement);
    // Not `whenStable()`: the app is not stable while the navigation waits for an answer
    const settle = () => new Promise(resolve => setTimeout(resolve, 250));

    app = root;
    document.body.append(root);
    fixture.componentInstance.native.set(tag === 'dialog');
    router.initialNavigation();
    await vi.waitFor(() => expect(router.navigated).toBe(true));
    await router.navigateByUrl('/items?item=42');
    await settle();

    const window = find<NativeDialog>('.window');
    const question = find<NativeDialog>('.question');
    const title = find<HTMLInputElement>('.window input[name=title]');
    /** How often the window left the screen */
    const closed = vi.fn();
    const questions = vi.fn();

    new MutationObserver(records => records.filter(({ oldValue }) => oldValue !== null).forEach(() => closed()))
      .observe(innerOf(window), { attributeFilter: ['open'], attributeOldValue: true });
    new MutationObserver(records => records.filter(({ oldValue }) => oldValue === null).forEach(() => questions()))
      .observe(innerOf(question), { attributeFilter: ['open'], attributeOldValue: true });

    await userEvent.click(title);
    await userEvent.keyboard('Hello');

    return {
      root, router, window, question, title, closed, questions, settle, find,
      click: async (selector: string) => {
        await userEvent.click(find(selector));
        await settle();
      },
      press: async (key: string) => {
        await userEvent.keyboard(key);
        await settle();
      },
      modal: (element: HTMLElement) => innerOf(element).matches(':modal'),
    };
  }

  it.each([['its close button', 'click', '.close'], ['Escape', 'press', '{Escape}']] as const)(
    'stays open under the question after %s, and as it was when the person keeps editing',
    async (_, does, what) => {
      const { router, window, question, title, closed, questions, find, modal, settle, ...person } = await setup();

      await person[does](what);
      expect(modal(question)).toBe(true);
      expect(modal(window)).toBe(true);

      await userEvent.click(find('.keep'));
      await settle();
      expect(question.open).toBe(false);
      expect(closed).not.toHaveBeenCalled();
      expect(questions).toHaveBeenCalledOnce();
      expect(find('.window input[name=title]')).toBe(title);
      expect(title.value).toBe('Hello');
      expect(window.contains(document.activeElement)).toBe(true);
      expect(router.url).toBe('/items?item=42');
    },
  );

  it.each([['its close button', 'click', '.close'], ['Escape', 'press', '{Escape}']] as const)(
    'closes with the question after %s when the person discards',
    async (_, does, what) => {
      const { router, window, question, closed, questions, ...person } = await setup();

      await person[does](what);
      expect(window.open).toBe(true);
      await person.click('.discard');
      expect(question.open).toBe(false);
      expect(window.open).toBe(false);
      expect(closed).toHaveBeenCalledOnce();
      expect(questions).toHaveBeenCalledOnce();
      expect(router.url).toBe('/items');
    },
  );

  it('gives the focus back to the field after Escape in the window and in the question, and stays open', async () => {
    const { window, question, title, closed, questions, press } = await setup();

    await press('{Escape}');
    expect(question.open).toBe(true);
    await press('{Escape}');
    expect(question.open).toBe(false);
    expect(window.open).toBe(true);
    expect(title.isConnected).toBe(true);
    expect(title.value).toBe('Hello');
    expect(questions).toHaveBeenCalledOnce();
    expect(document.activeElement).toBe(title);
    expect(closed).not.toHaveBeenCalled();
  });

  it('is there again with its text however often Escape is pressed', async () => {
    const { window, question, title, questions, press, modal } = await setup();

    // The browser lets no page hold back every Escape: some of these close the element by themselves
    for (const count of [1, 2, 3]) {
      await press('{Escape}');
      expect(modal(question)).toBe(true);
      await press('{Escape}');
      expect(question.open).toBe(false);
      expect(modal(window)).toBe(true);
      expect(title.isConnected).toBe(true);
      expect(title.value).toBe('Hello');
      expect(questions).toHaveBeenCalledTimes(count);
    }
  });

  it('is shown again when the element closed by itself and the person keeps editing', async () => {
    const { window, question, title, questions, click, modal } = await setup();

    await click('.done');
    expect(modal(question)).toBe(true);
    expect(window.open).toBe(false);
    await click('.keep');
    expect(question.open).toBe(false);
    expect(modal(window)).toBe(true);
    expect(title.isConnected).toBe(true);
    expect(title.value).toBe('Hello');
    expect(questions).toHaveBeenCalledOnce();

    await click('.done');
    await click('.discard');
    expect(window.open).toBe(false);
    expect(question.open).toBe(false);
    expect(questions).toHaveBeenCalledTimes(2);
  });

  it('leaves the cancel event of a file input in its content alone', async () => {
    const { window, question, find, settle } = await setup();
    const cancel = new Event('cancel', { bubbles: true, cancelable: true });

    find('.window input[type=file]').dispatchEvent(cancel);
    await settle();
    expect(cancel.defaultPrevented).toBe(false);
    expect(question.open).toBe(false);
    expect(window.open).toBe(true);
  });
});
