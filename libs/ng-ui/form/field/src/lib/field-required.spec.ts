import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { FieldModule } from './field.module';

/** Required and optional controls side by side, in both field kinds. */
@Component({
  imports: [FieldModule],
  template: `
    <form>
      <tui-field label="Name" id="required-text">
        <input name="name" ngModel required />
      </tui-field>
      <tui-field label="Filter" id="optional-text">
        <input name="q" ngModel />
      </tui-field>
      <tui-field label="Nickname" id="disabled-required">
        <input name="nickname" ngModel [required]="false" />
      </tui-field>
      <tui-check-field label="I agree" id="required-check">
        <input type="checkbox" name="agree" ngModel required />
      </tui-check-field>
      <tui-check-field label="Only gaps" id="optional-check">
        <input type="checkbox" name="gapsOnly" ngModel />
      </tui-check-field>
      <tui-check-field id="projected-label">
        <input type="checkbox" name="other" ngModel />
        <span>Projected text</span>
      </tui-check-field>
    </form>
  `,
})
class Form {}

describe('field required marker and labels', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  async function render() {
    const fixture = TestBed.createComponent(Form);
    document.body.append(fixture.nativeElement);
    await fixture.whenStable();

    const element: HTMLElement = fixture.nativeElement;
    const field = (id: string) => element.querySelector<HTMLElement>(`#${id}`)!;

    return {
      marked: (id: string) => Array.from(field(id).querySelectorAll('span')).some(s => s.textContent!.trim() === '*'),
      label: (id: string) => field(id).querySelector('label')!.textContent!.replace(/\s+/g, ' ').trim(),
    };
  }

  it('marks only required controls', async () => {
    const { marked } = await render();

    expect(marked('required-text')).toBe(true);
    expect(marked('optional-text')).toBe(false);
    expect(marked('disabled-required')).toBe(false);
    expect(marked('required-check')).toBe(true);
    expect(marked('optional-check')).toBe(false);
  });

  it('shows the label of a check field next to its control, or the projected text', async () => {
    const { label } = await render();

    expect(label('optional-check')).toBe('Only gaps');
    expect(label('required-check')).toBe('I agree*');
    expect(label('projected-label')).toBe('Projected text');
  });
});
