import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';

import { FieldModule } from './field.module';

/** A labelled group collecting its checkboxes under one key, and a bare one. */
@Component({
  imports: [FieldModule],
  template: `
    <form (tngValidSubmit)="submits.next($event)">
      <tui-check-group label="Deploy" hint="Once the version is published" ngModelGroup="deploy" id="deploy">
        <tui-check-field label="staging"><input type="checkbox" name="staging" [ngModel]="true" /></tui-check-field>
        <tui-check-field label="production"><input type="checkbox" name="production" [ngModel]="false" /></tui-check-field>
      </tui-check-group>
      <tui-check-group id="bare">
        <tui-check-field label="Only gaps"><input type="checkbox" name="gapsOnly" [ngModel]="false" /></tui-check-field>
      </tui-check-group>
      <button type="submit">Go</button>
    </form>
  `,
})
class Form {
  readonly submits = new Subject<unknown>();
}

/** The new board form as Çevik writes it: the group is one control holding the checked ids. */
@Component({
  imports: [FieldModule],
  template: `
    <form (tngValidSubmit)="submits.next($event)">
      <tui-check-group label="Collections" hint="Where the board shows up" name="collectionIds"
                       [ngModel]="selected" required id="collections">
        @for (collection of collections; track collection.id) {
          <tui-check-field [label]="collection.name">
            <input type="checkbox" tngCheckOption [value]="collection.id" />
          </tui-check-field>
        }
      </tui-check-group>
      <tui-check-group label="Tags" name="tags" [ngModel]="[]" [minlength]="minimum()" id="tags">
        <tui-check-field label="x"><input type="checkbox" tngCheckOption value="x" /></tui-check-field>
        <tui-check-field label="y"><input type="checkbox" tngCheckOption value="y" /></tui-check-field>
      </tui-check-group>
      <button type="submit">Create</button>
    </form>
  `,
})
class NewBoard {
  readonly collections = [{ id: 'c1', name: 'Work' }, { id: 'c2', name: 'Home' }, { id: 'c3', name: 'Ideas' }];
  readonly selected = ['c3'];
  readonly minimum = signal(0);
  readonly submits = new Subject<unknown>();
}

describe('tui-check-group', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  async function render<C extends { submits: Subject<unknown> }>(component: new () => C) {
    const fixture = TestBed.createComponent(component);
    document.body.append(fixture.nativeElement);
    await fixture.whenStable();

    const element: HTMLElement = fixture.nativeElement;
    const emitted: unknown[] = [];
    fixture.componentInstance.submits.subscribe(value => emitted.push(value));

    const group = (id: string) => element.querySelector<HTMLElement>(`#${id}`)!;

    return {
      fixture,
      emitted,
      group,
      component: fixture.componentInstance,
      info: (id: string) => group(id).querySelector(':scope > tui-field-info > [id]')?.textContent!.trim() ?? null,
      marked: (id: string) => Array.from(group(id).querySelectorAll('legend span')).some(s => s.textContent!.trim() === '*'),
      box: (value: string) => element.querySelector<HTMLInputElement>(`input[value="${value}"]`)!,
      click: async (value: string) => {
        element.querySelector<HTMLInputElement>(`input[value="${value}"]`)!.click();
        await fixture.whenStable();
      },
      submit: async () => {
        element.querySelector('button')!.click();
        await fixture.whenStable();
      },
    };
  }

  describe('as a group of checkbox controls', () => {
    it('shows its label as the legend and its hint under the group', async () => {
      const { group, info } = await render(Form);

      expect(group('deploy').querySelector('legend')!.textContent!.trim()).toBe('Deploy');
      expect(info('deploy')).toBe('Once the version is published');
    });

    it('draws no legend or hint when they are not given', async () => {
      const { group, info } = await render(Form);

      expect(group('bare').querySelector('legend')).toBeNull();
      expect(info('bare')).toBeNull();
    });

    it('collects its checkboxes under its ngModelGroup', async () => {
      const { emitted, submit } = await render(Form);

      await submit();

      expect(emitted).toEqual([{ deploy: { staging: true, production: false }, gapsOnly: false }]);
    });
  });

  describe('as one control of checked values', () => {
    it('checks the written values and submits the checked ones in option order', async () => {
      const { box, click, submit, emitted } = await render(NewBoard);

      expect([box('c1').checked, box('c2').checked, box('c3').checked]).toEqual([false, false, true]);

      await click('c1');
      await submit();

      expect(emitted).toEqual([{ collectionIds: ['c1', 'c3'], tags: [] }]);
    });

    it('marks a required group and shows its error on an invalid submit, then the hint once fixed', async () => {
      const { marked, info, click, submit, emitted, group, box } = await render(NewBoard);

      expect(marked('collections')).toBe(true);
      expect(marked('tags')).toBe(false);

      await click('c3');
      await submit();

      expect(emitted).toEqual([]);
      expect(group('collections').classList.contains('invalid')).toBe(true);
      expect(info('collections')).toBe('Choose at least one Where the board shows up');
      expect(document.activeElement).toBe(box('c1'));

      await click('c2');

      expect(group('collections').classList.contains('invalid')).toBe(false);
      expect(info('collections')).toBe('Where the board shows up');
    });

    it('words length errors as choices', async () => {
      const { component, fixture, click, submit, info } = await render(NewBoard);

      component.minimum.set(2);
      await fixture.whenStable();
      await click('x');
      await submit();

      expect(info('tags')).toBe('Choose at least 2');
    });
  });
});
