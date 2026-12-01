import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormsModule, NgForm } from '@angular/forms';
import { Subject } from 'rxjs';

import { ModelArrayDirective } from './model-array.directive';
import { ModelItemDirective } from './model-item.directive';
import { ResetOnDirective } from './reset-on.directive';
import { ValidSubmitDirective } from './valid-submit.directive';

interface Option {
  id: string;
  name: string;
  archived: boolean;
}

/** The select field editor as Çevik writes it: one row per option, the id in a hidden control. */
@Component({
  imports: [FormsModule, ModelArrayDirective, ModelItemDirective, ValidSubmitDirective, ResetOnDirective],
  template: `
    <form (tngValidSubmit)="submits.next($event)" [tngResetOn]="resets" tngResetTo="model">
      <input name="label" [ngModel]="'Status'" />
      <div tngModelArray="options">
        @for (option of options(); track option.id) {
          <fieldset tngModelItem>
            <input type="hidden" name="id" [ngModel]="option.id" />
            <input name="name" [ngModel]="option.name" required />
            <input type="checkbox" name="archived" [ngModel]="option.archived" />
          </fieldset>
        }
      </div>
      <button type="submit">Save</button>
    </form>
  `,
})
class FieldEditor {
  readonly options = signal<Option[]>([
    { id: 'o1', name: 'Todo', archived: false },
    { id: 'o2', name: 'Done', archived: true },
  ]);
  readonly submits = new Subject<{ label: string; options: Option[] }>();
  readonly resets = new Subject<void>();
}

/** Rows kept by the directive: added and removed without component state, with a nested array. */
@Component({
  imports: [FormsModule, ModelArrayDirective, ModelItemDirective],
  template: `
    <form>
      <div tngModelArray="steps" [tngModelArrayItems]="start()" #steps="tngModelArray">
        @for (step of steps.items(); track step) {
          <div tngModelItem>
            <input name="title" [ngModel]="step.title" />
            <div tngModelArray="checks">
              @for (check of step.checks; track check) {
                <div tngModelItem><input name="text" [ngModel]="check" /></div>
              }
            </div>
            <button type="button" class="remove" (click)="steps.remove(step)">Remove</button>
          </div>
        }
        <button type="button" class="add" (click)="steps.add({ title: 'new', checks: [] })">Add</button>
      </div>
    </form>
  `,
})
class StepsEditor {
  readonly start = signal([
    { title: 'one', checks: ['a', 'b'] },
    { title: 'two', checks: [] as string[] },
  ]);
}

describe('ModelArrayDirective', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  async function render<C>(component: new () => C) {
    const fixture = TestBed.createComponent(component);
    document.body.append(fixture.nativeElement);
    await fixture.whenStable();

    const element: HTMLElement = fixture.nativeElement;
    const form = fixture.debugElement.children[0].injector.get(NgForm);
    const stable = async () => {
      await fixture.whenStable();
      await fixture.whenStable();
    };

    return {
      fixture,
      form,
      element,
      component: fixture.componentInstance,
      stable,
      inputs: (name: string) => Array.from(element.querySelectorAll<HTMLInputElement>(`[name="${name}"]`)),
      click: async (selector: string, index = 0) => {
        element.querySelectorAll<HTMLElement>(selector)[index].click();
        await stable();
      },
    };
  }

  it('yields the rows as an array in page order', async () => {
    const { form } = await render(FieldEditor);

    expect(form.value).toEqual({
      label: 'Status',
      options: [
        { id: 'o1', name: 'Todo', archived: false },
        { id: 'o2', name: 'Done', archived: true },
      ],
    });
  });

  it('emits the edited rows on a valid submit', async () => {
    const { fixture, inputs, element } = await render(FieldEditor);
    const emitted: unknown[] = [];
    fixture.componentInstance.submits.subscribe(value => emitted.push(value));

    inputs('name')[1].value = 'Finished';
    inputs('name')[1].dispatchEvent(new Event('input'));
    element.querySelector('button')!.click();
    await fixture.whenStable();

    expect(emitted).toEqual([{
      label: 'Status',
      options: [
        { id: 'o1', name: 'Todo', archived: false },
        { id: 'o2', name: 'Finished', archived: true },
      ],
    }]);
  });

  it("keeps the rows' validation and focuses the first invalid row control", async () => {
    const { fixture, inputs, element, form } = await render(FieldEditor);
    const emitted: unknown[] = [];
    fixture.componentInstance.submits.subscribe(value => emitted.push(value));

    inputs('name')[1].value = '';
    inputs('name')[1].dispatchEvent(new Event('input'));
    await fixture.whenStable();
    element.querySelector('button')!.click();
    await fixture.whenStable();

    expect(emitted).toEqual([]);
    expect(form.valid).toBe(false);
    expect(form.form.get(['options', 0, 'name'])!.touched).toBe(true);
    expect(document.activeElement).toBe(inputs('name')[1]);
  });

  it('follows rows that are added, moved and removed', async () => {
    const { component, form, stable } = await render(FieldEditor);
    const [todo, done] = component.options();

    component.options.set([done, { id: 'o3', name: 'Doing', archived: false }, todo]);
    await stable();

    expect(form.value.options.map((option: Option) => option.id)).toEqual(['o2', 'o3', 'o1']);

    component.options.set([todo]);
    await stable();

    expect(form.value.options).toEqual([{ id: 'o1', name: 'Todo', archived: false }]);
  });

  it('resets the rows to their model values', async () => {
    const { component, inputs, form, stable } = await render(FieldEditor);

    inputs('name')[0].value = 'Edited';
    inputs('name')[0].dispatchEvent(new Event('input'));
    component.resets.next();
    await stable();

    expect(form.value.options[0]).toEqual({ id: 'o1', name: 'Todo', archived: false });
    expect(form.pristine).toBe(true);
  });

  it('adds and removes rows it keeps itself, with nested arrays', async () => {
    const { form, click, component, stable } = await render(StepsEditor);

    expect(form.value).toEqual({
      steps: [
        { title: 'one', checks: [{ text: 'a' }, { text: 'b' }] },
        { title: 'two', checks: [] },
      ],
    });

    await click('.add');
    await click('.remove', 0);

    expect(form.value).toEqual({
      steps: [
        { title: 'two', checks: [] },
        { title: 'new', checks: [] },
      ],
    });

    component.start.set([{ title: 'again', checks: [] }]);
    await stable();

    expect(form.value).toEqual({ steps: [{ title: 'again', checks: [] }] });
  });
});
