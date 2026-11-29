import { Component } from '@angular/core';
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

describe('tui-check-group', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  async function render() {
    const fixture = TestBed.createComponent(Form);
    document.body.append(fixture.nativeElement);
    await fixture.whenStable();

    const element: HTMLElement = fixture.nativeElement;
    const emitted: unknown[] = [];
    fixture.componentInstance.submits.subscribe(value => emitted.push(value));

    return {
      emitted,
      group: (id: string) => element.querySelector<HTMLElement>(`#${id}`)!,
      submit: async () => {
        element.querySelector('button')!.click();
        await fixture.whenStable();
      },
    };
  }

  it('shows its label as the legend and its hint under the group', async () => {
    const { group } = await render();

    expect(group('deploy').querySelector('legend')!.textContent!.trim()).toBe('Deploy');
    expect(group('deploy').querySelector(':scope > p')!.textContent!.trim()).toBe('Once the version is published');
  });

  it('draws no legend or hint when they are not given', async () => {
    const { group } = await render();

    expect(group('bare').querySelector('legend')).toBeNull();
    expect(group('bare').querySelector(':scope > p')).toBeNull();
  });

  it('collects its checkboxes under its ngModelGroup', async () => {
    const { emitted, submit } = await render();

    await submit();

    expect(emitted).toEqual([{ deploy: { staging: true, production: false }, gapsOnly: false }]);
  });
});
