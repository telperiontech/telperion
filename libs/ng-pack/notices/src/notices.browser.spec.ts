import { Component, inject, Injectable } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { messages, NoticesDirective, noticesSignal } from '.';

@Injectable({ providedIn: 'root' })
class Toasts {
  readonly notices = noticesSignal(messages);
}

@Component({
  selector: 'app-toasts',
  imports: [NoticesDirective],
  template: `
    <ol [tngNotices]="notices">
      @for (notice of notices(); track notice.id) {
        <li [attr.data-notice]="notice.id">
          {{ notice.content.text }} <button (click)="notices.dismiss(notice.id)">Close</button>
        </li>
      }
    </ol>
  `,
})
class ToastList {
  readonly notices = inject(Toasts).notices;
}

@Component({
  imports: [ToastList],
  template: `
    <input />
    <app-toasts class="page" />
    <dialog><app-toasts class="dialog" /></dialog>
  `,
})
class Page {}

describe('[tngNotices] in a real browser', () => {
  async function open() {
    const fixture = TestBed.createComponent(Page);
    const page: HTMLElement = fixture.nativeElement;
    const { notices } = TestBed.inject(Toasts);

    document.body.append(page);
    await fixture.whenStable();

    return {
      fixture,
      notices,
      field: page.querySelector('input')!,
      dialog: page.querySelector('dialog')!,
      buttons: (place: string) => [...page.querySelectorAll<HTMLButtonElement>(`.${place} button`)],
      escape: () => document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })),
    };
  }

  it('moves the focus on as notices close, back in the end, and does not stay held', async () => {
    const { fixture, notices, field, buttons, escape } = await open();

    ['a', 'b'].forEach(notices.show);
    await fixture.whenStable();
    field.focus();
    buttons('page')[0].focus();
    escape();
    await fixture.whenStable();
    expect(document.activeElement).toBe(buttons('page')[0]);
    escape();
    await fixture.whenStable();
    expect(document.activeElement).toBe(field);
    notices.show('c');
    expect(notices()[0].time.endsAt).not.toBeNull();
    fixture.destroy();
  });

  it('is behind a modal dialog, and works in it', async () => {
    const { fixture, notices, dialog, buttons } = await open();

    notices.show('Saved');
    dialog.showModal();
    await fixture.whenStable();
    buttons('page')[0].focus();
    expect(document.activeElement).not.toBe(buttons('page')[0]);
    buttons('dialog')[0].focus();
    expect(document.activeElement).toBe(buttons('dialog')[0]);
    buttons('dialog')[0].click();
    await fixture.whenStable();
    expect(notices()).toEqual([]);
    expect(dialog.open).toBe(true);
    fixture.destroy();
  });

  it('closes the notice and not the dialog around it with Escape', async () => {
    const { fixture, notices, dialog, buttons, escape } = await open();

    notices.show('Saved');
    dialog.showModal();
    await fixture.whenStable();
    buttons('dialog')[0].focus();
    expect(escape()).toBe(false);
    await fixture.whenStable();
    expect(notices()).toEqual([]);
    expect(dialog.open).toBe(true);
    fixture.destroy();
  });
});
