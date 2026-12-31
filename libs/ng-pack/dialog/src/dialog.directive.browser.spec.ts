import '@telperion/elements/dialog';

import { Component, CUSTOM_ELEMENTS_SCHEMA, signal, type Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormsModule, type NgForm } from '@angular/forms';
import { actionSignal } from '@telperion/ng-pack/action-signal';

import { DialogDirective, type NativeDialog } from './dialog.directive';
import { dialogSignal } from './dialog-signal';

interface Member {
  readonly id: string;
  readonly role: string;
}

/** Changing a role: a dialog with a form, a request that can be refused, and the target in its content */
class RolePage {
  readonly present = signal(true);
  readonly refused = signal(false);
  /** Whether the page keeps the user from dismissing the dialog */
  readonly held = signal(false);
  readonly saved: string[] = [];
  readonly change = actionSignal({
    request: async ({ id, role }: Member) => {
      await new Promise(resolve => setTimeout(resolve, 10));

      if (this.refused()) throw new Error('Keep one owner');

      this.saved.push(`${id}:${role}`);
    },
  });
  readonly changing = dialogSignal<Member>(this.change);

  submit(form: NgForm, { id }: Member): void {
    this.change.run({ id, ...form.value });
  }
}

const CONTENT = `
  @if (changing.shown(); as member) {
    <form #form="ngForm" (ngSubmit)="submit(form, member)">
      <h2>Role of {{ member.id }}</h2>
      <input name="role" [ngModel]="member.role" autofocus />
      @if (change.message(); as message) { <p role="alert">{{ message }}</p> }
      <button type="submit" [disabled]="change.pending()">Save</button>
    </form>
  }
`;

@Component({
  imports: [DialogDirective, FormsModule],
  template: `@if (present()) { <dialog [tngDialog]="changing" (cancel)="held() ? $event.preventDefault() : null">${CONTENT}</dialog> }`,
  styles: `
    dialog { opacity: 0; transition: opacity 120ms, display 120ms allow-discrete, overlay 120ms allow-discrete; }
    dialog[open] { opacity: 1; animation: pulse 1s infinite; }
    @keyframes pulse { to { outline-width: 3px; } }
  `,
})
class NativePage extends RolePage {}

@Component({
  imports: [DialogDirective, FormsModule],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  template: `@if (present()) { <tp-dialog [tngDialog]="changing" (cancel)="held() ? $event.preventDefault() : null">${CONTENT}</tp-dialog> }`,
})
class ElementPage extends RolePage {}

describe.each<[string, Type<RolePage>]>([['dialog', NativePage], ['tp-dialog', ElementPage]])('[tngDialog] on <%s>', (tag, page) => {
  const ada: Member = { id: 'ada', role: 'member' };
  const grace: Member = { id: 'grace', role: 'owner' };

  async function setup() {
    const fixture = TestBed.createComponent(page);
    await fixture.whenStable();

    const element = fixture.nativeElement.querySelector(tag) as NativeDialog;
    const inner = element.shadowRoot?.querySelector('dialog') ?? (element as unknown as HTMLDialogElement);

    return { fixture, element, inner, page: fixture.componentInstance, text: () => element.textContent!.trim(), visible: () => getComputedStyle(inner).display !== 'none' };
  }

  it('shows the content of the target as a modal and focuses its autofocus field', async () => {
    const { page, fixture, inner, text } = await setup();

    page.changing.open(ada);
    await fixture.whenStable();

    expect(inner.matches(':modal')).toBe(true);
    expect(text()).toContain('Role of ada');
    expect(document.activeElement?.getAttribute('name')).toBe('role');
  });

  it('stays open with the message when the request is refused, and closes when it succeeds', async () => {
    const { page, fixture, element, text } = await setup();
    page.refused.set(true);
    page.changing.open(ada);
    await fixture.whenStable();

    element.querySelector('button')!.click();
    await vi.waitFor(() => expect(text()).toContain('Keep one owner'));
    expect(element.open).toBe(true);

    page.refused.set(false);
    element.querySelector('button')!.click();
    await vi.waitFor(() => expect(element.open).toBe(false));
    expect(page.saved).toEqual(['ada:member']);
  });

  it('keeps the content while it fades out, and takes it away after', async () => {
    const { page, fixture, element, text, visible } = await setup();
    page.changing.open(ada);
    await fixture.whenStable();
    await new Promise(resolve => setTimeout(resolve, 200));

    page.changing.close();
    await fixture.whenStable();
    expect(element.open).toBe(false);
    expect(visible()).toBe(true);
    expect(text()).toContain('Role of ada');

    await vi.waitFor(() => expect(text()).toBe(''));
    expect(visible()).toBe(false);
  });

  it('closes the state when the user closes the element', async () => {
    const { page, fixture, inner, text } = await setup();
    page.changing.open(ada);
    await fixture.whenStable();

    inner.requestClose();
    await vi.waitFor(() => expect(page.changing()).toBeNull());
    await vi.waitFor(() => expect(text()).toBe(''));

    page.changing.open(grace);
    await fixture.whenStable();
    expect(inner.matches(':modal')).toBe(true);
  });

  it('closes with the state when the user dismisses the element', async () => {
    const { page, fixture, element, inner } = await setup();
    const closed = vi.fn();
    element.addEventListener('close', closed);
    page.changing.open(ada);
    await fixture.whenStable();

    inner.requestClose();
    expect(page.changing()).toBeNull();
    await vi.waitFor(() => expect(closed).toHaveBeenCalledOnce());
    expect(element.open).toBe(false);
    await vi.waitFor(() => expect(page.changing.shown()).toBeNull());
  });

  it('leaves the dialog open when the app prevents the cancel event', async () => {
    const { page, fixture, element, inner } = await setup();
    page.held.set(true);
    page.changing.open(ada);
    await fixture.whenStable();

    inner.requestClose();
    await fixture.whenStable();
    expect(element.open).toBe(true);
    expect(page.changing()).toBe(ada);
  });

  it('shows an element that closed by itself again when the state stays open', async () => {
    const { page, fixture, element, inner } = await setup();
    vi.spyOn(page.changing, 'close').mockImplementation(() => undefined);
    page.changing.open(ada);
    await fixture.whenStable();

    element.close();
    await vi.waitFor(() => expect(element.open).toBe(true));
    expect(inner.matches(':modal')).toBe(true);
  });

  it('stays open for the next target when it is opened again while it closes', async () => {
    const { page, fixture, inner, text } = await setup();
    page.changing.open(ada);
    await fixture.whenStable();

    page.changing.close();
    TestBed.tick();
    page.changing.open(grace);
    TestBed.tick();
    await new Promise(resolve => setTimeout(resolve, 250));
    await fixture.whenStable();

    expect(page.changing()).toBe(grace);
    expect(inner.matches(':modal')).toBe(true);
    expect(text()).toContain('Role of grace');
  });

  it('does not keep the target of a dialog that never got on screen, or whose element was removed', async () => {
    const { page, fixture } = await setup();
    page.changing.open(ada);
    page.changing.close();
    expect(page.changing.shown()).toBeNull();

    page.changing.open(ada);
    await fixture.whenStable();
    page.present.set(false);
    await fixture.whenStable();
    page.changing.close();
    expect(page.changing.shown()).toBeNull();
  });
});
