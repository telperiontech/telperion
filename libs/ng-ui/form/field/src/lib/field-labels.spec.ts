import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import axe from 'axe-core';

import { FieldModule } from './field.module';

/** The custom element tags alone: naming does not depend on what `<tp-select>` or `<tp-fan>` do inside. */
if (!customElements.get('tp-select')) customElements.define('tp-select', class extends HTMLElement {});

if (!customElements.get('tp-fan')) customElements.define('tp-fan', class extends HTMLElement {});

@Component({
  imports: [FieldModule],
  template: `
    <form>
      <tui-field label="Name" id="text">
        <input name="name" ngModel required />
      </tui-field>
      <tui-field label="Notes" id="textarea">
        <textarea name="notes" ngModel></textarea>
      </tui-field>
      <tui-field label="Size" id="select">
        <select name="size" ngModel><option value="s">S</option><option value="m">M</option></select>
      </tui-field>
      <tui-field label="Camera" id="tp-select">
        <tp-select name="camera"></tp-select>
      </tui-field>
      <tui-field label="Plan" id="tp-fan">
        <tp-fan name="plan"></tp-fan>
      </tui-field>
      <tui-field label="Search" id="own-label">
        <input name="q" ngModel aria-label="Search the catalog" />
      </tui-field>
      <span id="custom">Custom name</span>
      <tui-field label="Code" id="own-labelledby">
        <input name="code" ngModel aria-labelledby="custom" />
      </tui-field>
      <tui-check-field label="I agree" id="check">
        <input type="checkbox" name="agree" ngModel />
      </tui-check-field>
      <input name="outside" ngModel aria-label="Outside" id="outside" />
    </form>
  `,
})
class Form {}

describe('field labels', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  async function render() {
    const fixture = TestBed.createComponent(Form);
    document.body.append(fixture.nativeElement);
    await fixture.whenStable();

    const element: HTMLElement = fixture.nativeElement;
    const control = (id: string) => element.querySelector<HTMLElement>(`#${id} input, #${id} textarea, #${id} select, #${id} tp-select, #${id} tp-fan`)!;
    /** The text an `aria-labelledby` points at, whitespace collapsed. */
    const labelledBy = (control: HTMLElement) => (control.getAttribute('aria-labelledby') ?? '')
      .split(' ')
      .filter(Boolean)
      .map(id => document.getElementById(id)!.textContent!.replace(/\s+/g, ' ').trim())
      .join(' ');

    return { element, control, labelledBy };
  }

  it('names each projected control by the field label', async () => {
    const { control, labelledBy } = await render();

    expect(['text', 'textarea', 'select', 'tp-select', 'tp-fan'].map(id => labelledBy(control(id)))).toEqual(['Name *', 'Notes', 'Size', 'Camera', 'Plan']);
  });

  it('gives every field its own label id', async () => {
    const { control } = await render();
    const ids = ['text', 'textarea', 'select', 'tp-select', 'tp-fan'].map(id => control(id).getAttribute('aria-labelledby'));
    expect(new Set(ids).size).toBe(5);
  });

  it('hides the required marker from assistive technology', async () => {
    const { element } = await render();
    const marker = Array.from(element.querySelectorAll('#text legend span')).find(span => span.textContent!.trim() === '*')!;
    expect(marker.getAttribute('aria-hidden')).toBe('true');
  });

  it("keeps a control's own aria-label or aria-labelledby", async () => {
    const { control } = await render();

    expect(control('own-label').hasAttribute('aria-labelledby')).toBe(false);
    expect(control('own-labelledby').getAttribute('aria-labelledby')).toBe('custom');
  });

  it('leaves check fields and controls outside fields alone', async () => {
    const { control, element } = await render();

    expect(control('check').hasAttribute('aria-labelledby')).toBe(false);
    expect(element.querySelector('#outside')!.hasAttribute('aria-labelledby')).toBe(false);
  });

  it('passes the axe-core label rules', async () => {
    const { element } = await render();
    const { violations } = await axe.run(element, { runOnly: { type: 'rule', values: ['label', 'select-name', 'aria-valid-attr-value'] } });
    expect(violations.map(({ id, nodes }) => ({ id, nodes: nodes.map(node => node.target) }))).toEqual([]);
  });
});
