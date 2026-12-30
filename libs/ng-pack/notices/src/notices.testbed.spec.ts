import { AsyncPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, Injectable, Injector } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { actionSignal } from '@telperion/ng-pack/action-signal';
import { httpErrors } from '@telperion/ng-pack/utils';
import { Subject } from 'rxjs';

import { messages, NoticesDirective, noticesOf, noticesSignal, TimeLeftPipe } from '.';

@Injectable({ providedIn: 'root' })
class Toasts {
  readonly notices = noticesSignal(messages);
}

/** Lives as long as the app, and its runs end when the test says so */
@Injectable({ providedIn: 'root' })
class Members {
  readonly answer = new Subject<string>();
  readonly remove = actionSignal({
    request: (_name: string) => this.answer,
    errors: httpErrors({ 409: 'Keep one owner' }),
    strategy: 'concat',
  });
}

@Component({ template: '' })
class MembersPage {
  readonly members = inject(Members);
  readonly polite = new Subject<string>();

  constructor() {
    const { notices } = inject(Toasts);

    notices.follow(noticesOf(this.members.remove, {
      success: ({ input }) => `${input} removed`,
      failure: ({ message, input }) => ({ kind: 'error', text: `${input}: ${message}` }),
    }));
    notices.follow(this.polite, { until: 'destroyed' });
  }
}

@Component({
  imports: [AsyncPipe, NoticesDirective, TimeLeftPipe],
  template: `
    <ol [tngNotices]="notices" focusKey="F8">
      @for (notice of notices(); track notice.id) {
        <li [attr.data-notice]="notice.id">{{ notice.content.text }} ({{ notice | tngTimeLeft | async }}) <button>Close</button></li>
      }
    </ol>
  `,
})
class ToastList {
  readonly notices = inject(Toasts).notices;
}

describe('notices', () => {
  const texts = () => TestBed.inject(Toasts).notices().map(({ content }) => content.text);

  it('are a signal, with the methods next to it', () => {
    const { notices } = TestBed.inject(Toasts);

    notices.show('Saved');
    expect(texts()).toEqual(['Saved']);
    notices.dismiss(notices()[0].id);
    expect(notices()).toEqual([]);
  });

  describe('noticesOf', () => {
    it('says how a run ended, with the message of the action, also when the next run started already', () => {
      const { members } = TestBed.createComponent(MembersPage).componentInstance;
      const refused = new HttpErrorResponse({ status: 409 });

      members.remove.run('Ada');
      members.remove.run('Bob');
      members.answer.error(refused);
      expect(texts()).toEqual(['Ada: Keep one owner', 'Bob: Keep one owner']);
    });

    it('waits for a run that outlives the page, and then ends', () => {
      const page = TestBed.createComponent(MembersPage);
      const { members } = page.componentInstance;

      members.remove.run('Ada');
      page.destroy();
      members.answer.next('done');
      members.answer.complete();
      expect(texts()).toEqual(['Ada removed']);
      members.remove.run('Bob');
      expect(texts()).toEqual(['Ada removed']);
    });

    it('is not said twice by a page that was opened again', () => {
      TestBed.createComponent(MembersPage).destroy();

      const { members } = TestBed.createComponent(MembersPage).componentInstance;
      const { notices } = TestBed.inject(Toasts);

      members.remove.run('Ada');
      members.answer.complete();
      expect(notices().map(({ time }) => time.round)).toEqual([1]);
    });

    it('ends with an action of the page', () => {
      const injector = Injector.create({ providers: [], parent: TestBed.inject(Injector) });
      const complete = vi.fn();

      TestBed.runInInjectionContext(() => {
        noticesOf(actionSignal({ request: async () => 'x' }, injector), { success: 'Saved', failure: null }).subscribe({ complete });
      });
      injector.destroy();
      TestBed.resetTestingModule();
      expect(complete).toHaveBeenCalledOnce();
    });
  });

  it('go with the page when they are followed until it is destroyed', () => {
    const page = TestBed.createComponent(MembersPage);

    TestBed.inject(Toasts).notices.show('Mine');
    page.componentInstance.polite.next('Only here');
    expect(texts()).toEqual(['Mine', 'Only here']);
    page.destroy();
    expect(texts()).toEqual(['Mine']);
    expect(page.componentInstance.polite.observed).toBe(false);
  });

  it('are held, read, reached and closed through the list, and counted down by the pipe', async () => {
    const list = TestBed.createComponent(ToastList);
    const element: HTMLElement = list.nativeElement;
    const { notices } = list.componentInstance;

    document.body.append(element);
    await list.whenStable();
    notices.show('Saved');
    await list.whenStable();
    expect(element.querySelector('li')?.textContent).toContain('Saved (6000)');
    expect(element.querySelector('[aria-live=polite]')?.textContent).toBe('Saved');

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'F8' }));
    expect(document.activeElement).toBe(element.querySelector('ol'));
    element.querySelector('ol')?.dispatchEvent(new Event('pointerenter'));
    expect(notices()[0].time.endsAt).toBeNull();
    element.querySelector('button')?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(notices()).toEqual([]);
    list.destroy();
    expect(element.querySelector('[aria-live]')).toBeNull();
  });
});
