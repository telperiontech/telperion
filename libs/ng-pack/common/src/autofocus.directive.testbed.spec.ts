import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { AutofocusDirective } from './autofocus.directive';

@Component({
  imports: [AutofocusDirective],
  template: `
    <input id="outside" />
    <div class="menu">
      <div class="view">
        @if (view() === 'main') {
          <button id="main" [tngAutofocus]="enabled()">Settings</button>
        } @else {
          <button id="back" [tngAutofocus]="enabled()">Back</button>
        }
      </div>
      <button id="close">Close</button>
      <p>
        @if (within()) {
          <button id="scoped" tngAutofocus tngAutofocusWithin=".menu">Scoped</button>
        }
      </p>
    </div>
  `,
})
class Menu {
  readonly view = signal<'main' | 'settings'>('main');
  readonly enabled = signal(true);
  readonly within = signal(false);
}

describe('AutofocusDirective', () => {
  async function render() {
    const fixture = TestBed.createComponent(Menu);

    document.body.append(fixture.nativeElement);
    await fixture.whenStable();

    const byId = (id: string) => fixture.nativeElement.querySelector(`#${id}`) as HTMLElement;

    return { fixture, byId, menu: fixture.componentInstance };
  }

  afterEach(() => {
    (document.activeElement as HTMLElement | null)?.blur();
  });

  it('takes the focus once rendered when nothing has it', async () => {
    const { byId } = await render();

    expect(document.activeElement).toBe(byId('main'));
  });

  it('takes the focus for a replaced view, whose focused element was removed', async () => {
    const { fixture, byId, menu } = await render();

    menu.view.set('settings');
    await fixture.whenStable();

    expect(document.activeElement).toBe(byId('back'));
  });

  it('does not steal the focus from outside its container', async () => {
    const { fixture, byId, menu } = await render();

    byId('outside').focus();
    menu.view.set('settings');
    await fixture.whenStable();

    expect(document.activeElement).toBe(byId('outside'));
  });

  it('takes the focus from inside its container', async () => {
    const { fixture, byId, menu } = await render();

    byId('close').focus();
    menu.within.set(true);
    await fixture.whenStable();

    expect(document.activeElement).toBe(byId('scoped'));
  });

  it('does nothing when its input is false', async () => {
    const { fixture, byId, menu } = await render();

    (document.activeElement as HTMLElement).blur();
    menu.enabled.set(false);
    menu.view.set('settings');
    await fixture.whenStable();

    expect(document.activeElement).not.toBe(byId('back'));
  });
});
