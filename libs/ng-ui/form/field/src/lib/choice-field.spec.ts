import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';

import { FieldModule } from './field.module';

/** A required choice and an optional one with an initial value, as consumers write them. */
@Component({
  imports: [FieldModule],
  template: `
    <form (tngValidSubmit)="submits.next($event)">
      <tui-choice-field label="Bump" hint="The part of the version to raise" id="bump">
        @for (b of ['patch', 'minor', 'major']; track b) {
          <label><input type="radio" name="bump" [value]="b" ngModel required />{{ b }}</label>
        }
      </tui-choice-field>
      <tui-choice-field label="Channel" id="channel">
        <label><input type="radio" name="channel" value="latest" [ngModel]="'latest'" />latest</label>
        <label><input type="radio" name="channel" value="next" [ngModel]="'latest'" />next</label>
      </tui-choice-field>
      <button type="submit">Go</button>
    </form>
  `,
})
class Form {
  readonly submits = new Subject<Record<string, string>>();
}

describe('tui-choice-field', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  async function render() {
    const fixture = TestBed.createComponent(Form);
    document.body.append(fixture.nativeElement);
    await fixture.whenStable();

    const element: HTMLElement = fixture.nativeElement;
    const field = (id: string) => element.querySelector<HTMLElement>(`#${id}`)!;
    const emitted: Record<string, string>[] = [];
    fixture.componentInstance.submits.subscribe(value => emitted.push(value));

    return {
      emitted,
      field,
      marked: (id: string) => Array.from(field(id).querySelectorAll('legend span')).some(s => s.textContent!.trim() === '*'),
      info: (id: string) => field(id).querySelector('tui-field-info > [id]')!.textContent!.trim(),
      pick: async (value: string) => {
        Array.from(element.querySelectorAll('label')).find(l => l.textContent!.trim() === value)!.click();
        await fixture.whenStable();
      },
      submit: async () => {
        element.querySelector('button')!.click();
        await fixture.whenStable();
      },
    };
  }

  it('marks only a required choice', async () => {
    const { marked } = await render();

    expect(marked('bump')).toBe(true);
    expect(marked('channel')).toBe(false);
  });

  it('shows the error of an empty required choice on an invalid submit, then the hint once picked', async () => {
    const { emitted, field, info, pick, submit } = await render();

    expect(info('bump')).toBe('The part of the version to raise');

    await submit();

    expect(emitted).toEqual([]);
    expect(field('bump').classList.contains('invalid')).toBe(true);
    expect(info('bump')).toBe('This field is required The part of the version to raise');

    await pick('minor');

    expect(field('bump').classList.contains('invalid')).toBe(false);
    expect(info('bump')).toBe('The part of the version to raise');
  });

  it('submits the picked value of each choice', async () => {
    const { emitted, pick, submit } = await render();

    await pick('major');
    await submit();

    expect(emitted).toEqual([{ bump: 'major', channel: 'latest' }]);
  });
});
