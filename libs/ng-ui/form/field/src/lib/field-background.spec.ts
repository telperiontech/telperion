import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { FieldModule } from './field.module';

@Component({
  imports: [FieldModule],
  template: `
    <form>
      <tui-field label="Name"><input name="name" ngModel /></tui-field>
      <tui-choice-field label="Bump">
        <label><input type="radio" name="bump" value="patch" ngModel />patch</label>
      </tui-choice-field>
    </form>
  `,
})
class Form {}

/**
 * The fields fill with `--tui-field-background`, else `Canvas`: the page colour of the used `color-scheme`, so a
 * dark page gets dark fields without setting the variable (Tailwind turns `bg-(--x,Canvas)` into
 * `background-color: var(--x, Canvas)`).
 */
describe('field background', () => {
  async function render() {
    const fixture = TestBed.createComponent(Form);
    await fixture.whenStable();

    return fixture.nativeElement as HTMLElement;
  }

  it.each(['tui-field [field-input]', 'tui-choice-field [field-options]'])(
    'fills %s with --tui-field-background, falling back to Canvas',
    async selector => {
      const box = (await render()).querySelector(selector)!;

      expect(box.classList).toContain('bg-(--tui-field-background,Canvas)');
      expect(box.className).not.toContain('--tp-color-white');
    },
  );
});
