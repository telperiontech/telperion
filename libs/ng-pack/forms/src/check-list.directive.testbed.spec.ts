import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormsModule, NgForm } from '@angular/forms';
import { Subject } from 'rxjs';

import { CheckListDirective } from './check-list.directive';
import { CheckOptionDirective } from './check-option.directive';
import { ResetOnDirective } from './reset-on.directive';
import { ValidSubmitDirective } from './valid-submit.directive';

interface Board {
  title: string;
  collectionIds: string[];
}

@Component({
  imports: [FormsModule, CheckListDirective, CheckOptionDirective, ValidSubmitDirective, ResetOnDirective],
  template: `
    <form (tngValidSubmit)="submits.next($event)" [tngResetOn]="resets">
      <input name="title" ngModel />
      <fieldset tngCheckList name="collectionIds" [ngModel]="selected()" [required]="required()" [disabled]="disabled()">
        @for (collection of collections(); track collection) {
          <label><input type="checkbox" tngCheckOption [value]="collection" />{{ collection }}</label>
        }
      </fieldset>
      <button type="submit">Save</button>
    </form>
  `,
})
class BoardForm {
  readonly collections = signal(['a', 'b', 'c']);
  readonly selected = signal<string[] | null>(['c']);
  readonly required = signal(true);
  readonly disabled = signal(false);
  readonly submits = new Subject<Board>();
  readonly resets = new Subject<void>();
}

describe('CheckListDirective', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  async function render() {
    const fixture = TestBed.createComponent(BoardForm);
    document.body.append(fixture.nativeElement);
    await fixture.whenStable();

    const element: HTMLElement = fixture.nativeElement;
    const form = fixture.debugElement.children[0].injector.get(NgForm);
    const emitted: Board[] = [];
    fixture.componentInstance.submits.subscribe(value => emitted.push(value));

    const box = (value: string) => element.querySelector<HTMLInputElement>(`input[value="${value}"]`)!;

    return {
      fixture,
      form,
      emitted,
      component: fixture.componentInstance,
      box,
      checked: () => Array.from(element.querySelectorAll<HTMLInputElement>('input[type=checkbox]')).filter(input => input.checked).map(input => input.value),
      click: async (value: string) => {
        box(value).click();
        await fixture.whenStable();
      },
      submit: async () => {
        element.querySelector('button')!.click();
        await fixture.whenStable();
      },
    };
  }

  it('checks the options of the written list', async () => {
    const { checked, form } = await render();

    expect(checked()).toEqual(['c']);
    expect(form.value).toEqual({ title: '', collectionIds: ['c'] });
  });

  it('yields the checked values in the order of the options', async () => {
    const { click, submit, emitted } = await render();

    await click('a');
    await submit();

    expect(emitted).toEqual([{ title: '', collectionIds: ['a', 'c'] }]);
  });

  it('drops a value when its option is unchecked', async () => {
    const { click, form } = await render();

    await click('b');
    await click('c');

    expect(form.value.collectionIds).toEqual(['b']);
    expect(form.dirty).toBe(true);
  });

  it('keeps written values that have no option after the others', async () => {
    const { component, fixture, click, form } = await render();

    component.selected.set(['archived', 'b']);
    await fixture.whenStable();
    await click('a');

    expect(form.value.collectionIds).toEqual(['a', 'b', 'archived']);
  });

  it('is invalid with no value checked when required, and focuses the first option on submit', async () => {
    const { component, fixture, click, submit, emitted, form, box } = await render();

    await click('c');
    expect(form.controls['collectionIds'].errors).toEqual({ required: true });

    await submit();
    expect(emitted).toEqual([]);
    expect(form.controls['collectionIds'].touched).toBe(true);
    expect(document.activeElement).toBe(box('a'));

    component.required.set(false);
    await fixture.whenStable();
    await submit();
    expect(emitted).toEqual([{ title: '', collectionIds: [] }]);
  });

  it('is touched once focus leaves the group', async () => {
    const { box, form, fixture } = await render();

    box('a').focus();
    box('b').focus();
    expect(form.controls['collectionIds'].touched).toBe(false);

    document.querySelector<HTMLInputElement>('[name="title"]')!.focus();
    await fixture.whenStable();
    expect(form.controls['collectionIds'].touched).toBe(true);
  });

  it('disables every option with the control', async () => {
    const { component, fixture, box, form } = await render();

    component.disabled.set(true);
    await fixture.whenStable();

    expect(['a', 'b', 'c'].map(value => box(value).disabled)).toEqual([true, true, true]);
    expect(form.controls['collectionIds'].disabled).toBe(true);
  });

  it('empties the list on a reset', async () => {
    const { component, fixture, checked, form } = await render();

    component.resets.next();
    await fixture.whenStable();

    expect(checked()).toEqual([]);
    expect(form.value.collectionIds).toEqual(null);
  });
});
