import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import axe from 'axe-core';

import { FieldModule } from './field.module';

@Component({
  imports: [FieldModule],
  template: `
    <form>
      <tui-field compact id="row">
        <select name="role" ngModel required [attr.aria-label]="'Role of ' + member()"><option value="a">A</option></select>
      </tui-field>
      <tui-field [label]="label()" hint="Shown to all" id="plain"><input name="name" ngModel required /></tui-field>
    </form>
  `,
})
class Page {
  readonly member = signal('Ada');
  readonly label = signal('Name');
}

describe('tui-field compact and without a label', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  async function render() {
    const fixture = TestBed.createComponent(Page);
    document.body.append(fixture.nativeElement);
    await fixture.whenStable();

    const element: HTMLElement = fixture.nativeElement;

    return { fixture, element, component: fixture.componentInstance, field: (id: string) => element.querySelector<HTMLElement>(`#${id}`)! };
  }

  it('keeps the height of a line for the info line, except in a compact field', async () => {
    const { field } = await render();

    expect(field('plain').querySelector('tui-field-info')!.classList.contains('min-h-5')).toBe(true);
    expect(field('row').querySelector('tui-field-info')!.classList.contains('min-h-5')).toBe(false);
  });

  it('shows the error of a compact field', async () => {
    const { fixture, field } = await render();

    field('row').querySelector('select')!.dispatchEvent(new Event('blur'));
    await fixture.whenStable();

    expect(field('row').querySelector('tui-field-info')!.textContent!.trim()).toBe('This field is required');
  });

  it('draws no legend and no marker without a label, and leaves the name to the control', async () => {
    const { field } = await render();

    expect(field('row').querySelector('legend')).toBeNull();
    expect(field('row').textContent).not.toContain('*');
    expect(field('row').querySelector('select')!.hasAttribute('aria-labelledby')).toBe(false);
  });

  it('names the control by the label while there is one', async () => {
    const { fixture, component, field } = await render();
    const input = field('plain').querySelector('input')!;
    expect(input.getAttribute('aria-labelledby')).toBe(field('plain').querySelector('legend')!.id);

    component.label.set('');
    await fixture.whenStable();
    expect(input.hasAttribute('aria-labelledby')).toBe(false);
  });

  it('passes the axe-core name rules with a bound aria-label', async () => {
    const { element } = await render();
    const { violations } = await axe.run(element, { runOnly: { type: 'rule', values: ['label', 'select-name', 'aria-valid-attr-value'] } });

    expect(violations).toEqual([]);
  });
});
