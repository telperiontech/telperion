import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import axe from 'axe-core';

import { FieldModule } from './field.module';

/** The custom element tags alone: describing does not depend on what `<tp-select>` or `<tp-fan>` do inside. */
if (!customElements.get('tp-select')) customElements.define('tp-select', class extends HTMLElement {});

if (!customElements.get('tp-fan')) customElements.define('tp-fan', class extends HTMLElement {});

@Component({
  imports: [FieldModule],
  template: `
    <form (tngValidSubmit)="0">
      <tui-field label="Name" hint="As on your passport" id="hinted">
        <input name="name" ngModel required minlength="3" />
      </tui-field>
      <tui-field label="Notes" id="plain">
        <textarea name="notes" ngModel></textarea>
      </tui-field>
      <span id="own">Shown on your profile</span>
      <tui-field label="Nick" hint="Public" id="own-hinted">
        <input name="nick" ngModel aria-describedby="own" />
      </tui-field>
      <tui-field label="Alias" id="own-plain">
        <input name="alias" ngModel aria-describedby="own" />
      </tui-field>
      <tui-field label="Camera" hint="The one on your desk" id="tp-select">
        <tp-select name="camera"></tp-select>
      </tui-field>
      <tui-field label="Plan" hint="Billed monthly" id="tp-fan">
        <tp-fan name="plan"></tp-fan>
      </tui-field>
      <tui-check-field label="I agree" hint="Read the terms first" id="check">
        <input type="checkbox" name="agree" ngModel required />
      </tui-check-field>
      <tui-check-group label="Deploy" hint="Once the version is published" ngModelGroup="deploy" id="group">
        <tui-check-field label="staging" hint="Hidden in a group"><input type="checkbox" name="staging" ngModel /></tui-check-field>
        <tui-check-field label="production"><input type="checkbox" name="production" ngModel required /></tui-check-field>
      </tui-check-group>
      <tui-check-group label="Tags" name="tags" [ngModel]="[]" required id="list">
        <tui-check-field label="x"><input type="checkbox" tngCheckOption value="x" /></tui-check-field>
      </tui-check-group>
      <tui-check-group label="Bare" ngModelGroup="bare" id="bare">
        <tui-check-field label="y"><input type="checkbox" name="y" ngModel /></tui-check-field>
      </tui-check-group>
      <tui-choice-field label="Bump" hint="The part to raise" id="choice">
        <label><input type="radio" name="bump" value="patch" ngModel required />patch</label>
        <label><input type="radio" name="bump" value="minor" ngModel required />minor</label>
      </tui-choice-field>
      <input name="outside" ngModel required aria-label="Outside" id="outside" />
      <button type="submit">Go</button>
    </form>
  `,
})
class Form {}

describe('field descriptions', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  async function render() {
    const fixture = TestBed.createComponent(Form);
    document.body.append(fixture.nativeElement);
    await fixture.whenStable();

    const element: HTMLElement = fixture.nativeElement;
    const field = (id: string) => element.querySelector<HTMLElement>(`#${id}`)!;
    const control = (id: string) => field(id).querySelector<HTMLElement>('input, textarea, select, tp-select, tp-fan')!;
    /** The text an `aria-describedby` points at, whitespace collapsed; `null` without the attribute. */
    const describedBy = (described: Element) => described.hasAttribute('aria-describedby')
      ? described.getAttribute('aria-describedby')!
        .split(' ')
        .map(id => document.getElementById(id)!.textContent!.replace(/\s+/g, ' ').trim())
        .join(' | ')
      : null;
    const info = (id: string) => field(id).querySelector<HTMLElement>(':scope > tui-field-info > [id]')!;

    return {
      fixture,
      element,
      field,
      control,
      describedBy,
      info,
      type: async (id: string, value: string) => {
        const input = control(id) as HTMLInputElement;
        input.value = value;
        input.dispatchEvent(new Event('input'));
        await fixture.whenStable();
      },
      submit: async () => {
        element.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
        await fixture.whenStable();
      },
    };
  }

  describe('in tui-field', () => {
    it('describes the control by the info line holding the hint', async () => {
      const { control, describedBy, info } = await render();

      expect(info('hinted').id).toMatch(/^tui-field-info-\d+$/);
      expect(control('hinted').getAttribute('aria-describedby')).toBe(info('hinted').id);
      expect(describedBy(control('hinted'))).toBe('As on your passport');
    });

    it('gives every field its own info id', async () => {
      const { info } = await render();
      const ids = ['hinted', 'plain', 'own-hinted', 'own-plain', 'tp-select', 'tp-fan', 'check', 'group', 'choice'].map(id => info(id).id);
      expect(new Set(ids).size).toBe(ids.length);
    });

    it('does not describe the control by an empty info line', async () => {
      const { control, info } = await render();

      expect(info('plain').id).toMatch(/^tui-field-info-\d+$/);
      expect(control('plain').hasAttribute('aria-describedby')).toBe(false);
    });

    it("adds the field's info line after the control's own aria-describedby", async () => {
      const { control, describedBy, info } = await render();

      expect(control('own-hinted').getAttribute('aria-describedby')).toBe(`own ${info('own-hinted').id}`);
      expect(describedBy(control('own-hinted'))).toBe('Shown on your profile | Public');
      expect(control('own-plain').getAttribute('aria-describedby')).toBe('own');
    });

    it('describes a tp-select, which forwards it to its combobox', async () => {
      const { control, describedBy } = await render();

      expect(describedBy(control('tp-select'))).toBe('The one on your desk');
    });

    it('describes a tp-fan, which forwards it to its combobox', async () => {
      const { control, describedBy } = await render();

      expect(describedBy(control('tp-fan'))).toBe('Billed monthly');
    });

    it('marks the control invalid and describes it by the error while the field shows it', async () => {
      const { control, describedBy, type, submit } = await render();

      expect(control('hinted').hasAttribute('aria-invalid')).toBe(false);
      expect(control('plain').hasAttribute('aria-invalid')).toBe(false);

      await submit();

      expect(control('hinted').getAttribute('aria-invalid')).toBe('true');
      expect(describedBy(control('hinted'))).toBe('This field is required As on your passport');
      expect(control('plain').hasAttribute('aria-invalid')).toBe(false);

      await type('hinted', 'ab');

      expect(control('hinted').getAttribute('aria-invalid')).toBe('true');
      expect(describedBy(control('hinted'))).toBe('At least 3 characters are required As on your passport');

      await type('hinted', 'abc');

      expect(control('hinted').hasAttribute('aria-invalid')).toBe(false);
      expect(describedBy(control('hinted'))).toBe('As on your passport');
    });

    it('describes a field without a hint only while it shows an error', async () => {
      const { field, control, describedBy, submit } = await render();
      const input = control('list');

      expect(input.hasAttribute('aria-describedby')).toBe(false);
      expect(field('list').querySelector('fieldset')!.hasAttribute('aria-describedby')).toBe(false);

      await submit();

      expect(describedBy(field('list').querySelector('fieldset')!)).toBe('Choose at least one');
    });

    it('announces only the error, through a live region that is always there', async () => {
      const { info, type, submit } = await render();
      const live = () => info('hinted').querySelector('[aria-live]')!;

      expect(live().getAttribute('aria-live')).toBe('polite');
      expect(live().textContent!.trim()).toBe('');
      expect(info('hinted').textContent!.trim()).toBe('As on your passport');

      await submit();
      expect(live().textContent!.trim()).toBe('This field is required');

      await type('hinted', 'abc');
      expect(live().textContent!.trim()).toBe('');
      expect(info('hinted').querySelectorAll('[aria-live]').length).toBe(1);
      expect(info('hinted').hasAttribute('role')).toBe(false);
    });

    it('leaves controls outside fields alone', async () => {
      const { element, submit } = await render();
      const outside = element.querySelector('#outside')!;

      await submit();

      expect(outside.hasAttribute('aria-describedby')).toBe(false);
      expect(outside.hasAttribute('aria-invalid')).toBe(false);
    });
  });

  describe('in tui-check-field', () => {
    it('describes the checkbox by its hint, then by its error, and marks it invalid', async () => {
      const { control, describedBy, submit } = await render();

      expect(describedBy(control('check'))).toBe('Read the terms first');
      expect(control('check').hasAttribute('aria-invalid')).toBe(false);

      await submit();

      expect(describedBy(control('check'))).toBe('This field is required Read the terms first');
      expect(control('check').getAttribute('aria-invalid')).toBe('true');
    });
  });

  describe('in groups', () => {
    it('describes the fieldset of a check group, not its checkboxes', async () => {
      const { field, describedBy } = await render();

      expect(describedBy(field('group').querySelector('fieldset')!)).toBe('Once the version is published');
      expect(Array.from(field('group').querySelectorAll('input')).map(box => box.hasAttribute('aria-describedby'))).toEqual([false, false]);
    });

    it('does not describe a check group without a hint or an error', async () => {
      const { field } = await render();

      expect(field('bare').querySelector('fieldset')!.hasAttribute('aria-describedby')).toBe(false);
    });

    it('describes a checkbox in a group by its own shown error', async () => {
      const { field, describedBy, submit } = await render();
      const production = field('group').querySelectorAll('input')[1];

      await submit();

      expect(describedBy(production)).toBe('This field is required');
      expect(production.getAttribute('aria-invalid')).toBe('true');
    });

    it('does not set aria-invalid on a group or its options', async () => {
      const { field, submit } = await render();

      await submit();

      expect(field('list').classList.contains('invalid')).toBe(true);
      expect(field('choice').classList.contains('invalid')).toBe(true);
      expect(field('list').querySelector('[aria-invalid]')).toBeNull();
      expect(field('choice').querySelector('[aria-invalid]')).toBeNull();
    });

    it('describes the fieldset of a choice field, not its radios', async () => {
      const { field, describedBy, submit } = await render();
      const fieldset = field('choice').querySelector('fieldset')!;

      expect(describedBy(fieldset)).toBe('The part to raise');
      expect(field('choice').querySelector('input[aria-describedby]')).toBeNull();

      await submit();

      expect(describedBy(fieldset)).toBe('This field is required The part to raise');
      expect(field('choice').querySelector('input[aria-describedby]')).toBeNull();
    });
  });

  it('passes the axe-core ARIA rules with errors shown', async () => {
    const { element, submit } = await render();

    await submit();

    // The stub <tp-select> and <tp-fan> are role-less hosts; the real ones forward their ARIA to the combobox inside.
    const { violations } = await axe.run({ include: [element], exclude: ['tp-select', 'tp-fan'] }, {
      runOnly: { type: 'rule', values: ['aria-valid-attr-value', 'aria-allowed-attr', 'aria-prohibited-attr'] },
    });
    expect(violations.map(({ id, nodes }) => ({ id, nodes: nodes.map(node => node.target) }))).toEqual([]);
  });
});
