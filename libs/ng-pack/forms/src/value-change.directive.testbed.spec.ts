import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { Subject } from 'rxjs';

import { ValueChangeDirective } from './value-change.directive';

interface Filter {
  source: string;
  actor: string;
  only?: { failed: boolean };
}

@Component({
  imports: [FormsModule, ValueChangeDirective],
  template: `
    <form (tngValueChange)="filters.next($event)">
      <select name="source" [ngModel]="'all'">
        <option value="all">all</option>
        <option value="api">api</option>
      </select>
      <input type="search" name="actor" ngModel required />
      <div ngModelGroup="only">
        <input type="checkbox" name="failed" [ngModel]="false" />
      </div>
    </form>
  `,
})
class FilterForm {
  readonly filters = new Subject<Filter>();
}

describe('ValueChangeDirective', () => {
  async function render() {
    const fixture = TestBed.createComponent(FilterForm);
    const emitted: Filter[] = [];
    fixture.componentInstance.filters.subscribe(value => emitted.push(value));
    await fixture.whenStable();

    const element: HTMLElement = fixture.nativeElement;
    return {
      emitted,
      type: async (name: string, value: string) => {
        const input = element.querySelector<HTMLInputElement>(`[name="${name}"]`)!;
        input.value = value;
        input.dispatchEvent(new Event('input'));
        await fixture.whenStable();
      },
      choose: async (name: string, value: string) => {
        const select = element.querySelector<HTMLSelectElement>(`[name="${name}"]`)!;
        select.value = value;
        select.dispatchEvent(new Event('change'));
        await fixture.whenStable();
      },
      tick: async (name: string) => {
        element.querySelector<HTMLInputElement>(`[name="${name}"]`)!.click();
        await fixture.whenStable();
      },
    };
  }

  it('emits the start values the controls get from the model', async () => {
    const { emitted } = await render();

    expect(emitted.at(-1)).toEqual({ source: 'all', actor: '', only: { failed: false } });
  });

  it('emits the whole value on each change of any control, also when invalid', async () => {
    const { emitted, type, choose, tick } = await render();
    const start = emitted.length;

    await type('actor', 'token:');
    await choose('source', 'api');
    await tick('failed');

    expect(emitted.slice(start)).toEqual([
      { source: 'all', actor: 'token:', only: { failed: false } },
      { source: 'api', actor: 'token:', only: { failed: false } },
      { source: 'api', actor: 'token:', only: { failed: true } },
    ]);
  });

  it('does not emit a value equal to the last one', async () => {
    const { emitted, type } = await render();

    await type('actor', 'x');
    const count = emitted.length;
    await type('actor', 'x');

    expect(emitted.length).toBe(count);
  });
});
