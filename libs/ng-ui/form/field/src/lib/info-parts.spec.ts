import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { FieldModule } from './field.module';
import type { FieldMessages } from './messages';

@Component({
  imports: [FieldModule],
  template: `
    <form [tuiFieldMessages]="messages()">
      <tui-field label="Key" hint="Lower case letters" id="both"><input name="key" ngModel required minlength="3" /></tui-field>
      <tui-field label="Name" id="error"><input name="name" ngModel required /></tui-field>
      <tui-check-group label="Deploy" ngModelGroup="deploy">
        <tui-check-field label="now" hint="Hidden in a group" id="grouped"><input type="checkbox" name="now" ngModel required /></tui-check-field>
      </tui-check-group>
    </form>
  `,
})
class Page {
  readonly messages = signal<FieldMessages | null>(null);
}

describe('tui-field-info with an error and a hint', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  async function render() {
    const fixture = TestBed.createComponent(Page);
    document.body.append(fixture.nativeElement);
    await fixture.whenStable();

    const element: HTMLElement = fixture.nativeElement;
    const set = (id = 'both') => element.querySelector<HTMLElement>(`#${id} tp-details-set`);
    // The `toggle` event of a <details> comes in a task of its own
    const settle = async () => {
      await new Promise(resolve => setTimeout(resolve, 10));
      await fixture.whenStable();
    };

    return {
      component: fixture.componentInstance,
      set,
      settle,
      open: () => Array.from(set()!.querySelectorAll('details')).filter(details => details.open).map(details => details.textContent!.trim()),
      buttons: () => Array.from(set()!.querySelectorAll('summary')),
      type: async (id: string, value: string) => {
        const input = element.querySelector<HTMLInputElement>(`#${id} input`)!;
        input.value = value;
        input.dispatchEvent(new Event('input'));
        input.dispatchEvent(new Event('change'));
        await settle();
      },
      openHint: async () => {
        set()!.querySelectorAll('details')[1].open = true;
        await settle();
      },
      text: () => element.querySelector('#both tui-field-info > [id]')!,
    };
  }

  it('is plain text while there is only a hint or only an error', async () => {
    const { set, text, type } = await render();

    expect(set()).toBeNull();
    expect(text().classList.contains('sr-only')).toBe(false);

    await type('error', '');
    expect(set('error')).toBeNull();
  });

  it('opens the error, and keeps both texts for assistive technology', async () => {
    const { open, text, type } = await render();

    await type('both', 'a');

    expect(open()).toEqual(['At least 3 characters are required']);
    expect(text().classList.contains('sr-only')).toBe(true);
    expect(text().textContent!.trim()).toBe('At least 3 characters are required Lower case letters');
  });

  it('swaps to the hint, and keeps it open while the error stays the same', async () => {
    const { open, openHint, type } = await render();
    await type('both', 'a');

    await openHint();
    expect(open()).toEqual(['Lower case letters']);

    await type('both', 'ab');
    expect(open()).toEqual(['Lower case letters']);
  });

  it('opens the error again when it changes', async () => {
    const { open, openHint, type } = await render();
    await type('both', 'a');
    await openHint();

    await type('both', '');

    expect(open()).toEqual(['This field is required']);
  });

  it('goes back to the plain hint once the error is fixed', async () => {
    const { set, text, type } = await render();
    await type('both', 'a');

    await type('both', 'abc');

    expect(set()).toBeNull();
    expect(text().textContent!.trim()).toBe('Lower case letters');
  });

  it('names its buttons, in the language of the messages', async () => {
    const { component, buttons, type, settle } = await render();
    await type('both', 'a');
    expect(buttons().map(button => button.getAttribute('aria-label'))).toEqual(['Error', 'Hint']);

    component.messages.set({ labels: { error: 'Hata', hint: 'İpucu' } });
    await settle();
    expect(buttons().map(button => button.getAttribute('aria-label'))).toEqual(['Hata', 'İpucu']);
  });

  it('leaves the hint of a check field in a group out, as without an error', async () => {
    const { set, type } = await render();

    await type('grouped', '');

    expect(set('grouped')).toBeNull();
  });
});
