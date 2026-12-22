import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';

import { FieldModule } from './field.module';

/** An edit form whose value nobody changed: only the server knows that the key is taken. */
@Component({
  imports: [FieldModule],
  template: `
    <form (tngValidSubmit)="submits.next($event)">
      <tui-field label="Key" [messages]="{ taken: '{value} is taken' }">
        <input name="key" [ngModel]="'admin'" required [tngRejectValue]="taken()" tngRejectValueAs="taken" />
      </tui-field>
      <button type="submit">Save</button>
    </form>
  `,
})
class Page {
  readonly submits = new Subject<{ key: string }>();
  readonly taken = signal<string[]>([]);
}

describe('tui-field with tngRejectValue', () => {
  it('shows a refusal that comes after a valid submit, until the value is edited', async () => {
    const fixture = TestBed.createComponent(Page);
    fixture.componentInstance.submits.subscribe(({ key }) => fixture.componentInstance.taken.update(keys => [...keys, key]));
    document.body.append(fixture.nativeElement);
    await fixture.whenStable();

    const element: HTMLElement = fixture.nativeElement;
    const input = element.querySelector('input')!;
    const info = () => element.querySelector('tui-field-info')!.textContent!.trim();

    element.querySelector('button')!.click();
    await fixture.whenStable();
    expect(info()).toBe('admin is taken');
    expect(input.getAttribute('aria-invalid')).toBe('true');

    input.value = 'ops';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(info()).toBe('');
    expect(input.hasAttribute('aria-invalid')).toBe(false);

    fixture.nativeElement.remove();
  });
});
