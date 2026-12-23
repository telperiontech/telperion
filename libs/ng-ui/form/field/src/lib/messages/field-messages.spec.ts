import { Component, ErrorHandler, inject, Injectable, signal, type Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NgForm } from '@angular/forms';
import { BehaviorSubject, Subject } from 'rxjs';

import { FieldModule } from '../field.module';
import type { FieldMessages } from './field-messages';
import { provideFieldMessages } from './provide-field-messages';

const TR: FieldMessages = {
  required: 'Bu alan zorunlu',
  minlength: 'En az {requiredLength} karakter',
  max: ({ max }) => `En çok ${max}`,
  choices: { required: 'En az birini seçin', minlength: 'En az {requiredLength} seçim' },
};

@Component({
  imports: [FieldModule],
  template: `
    <form>
      <tui-field label="Name"><input name="name" ngModel required /></tui-field>
      <tui-field label="Nick"><input name="nick" [ngModel]="'a'" minlength="3" /></tui-field>
      <tui-field label="Age"><input type="number" name="age" [ngModel]="200" max="120" /></tui-field>
      <tui-field label="Email"><input name="email" [ngModel]="'x'" email /></tui-field>
      <tui-check-group label="Tags" name="tags" [ngModel]="[]" required>
        <tui-check-field label="x"><input type="checkbox" tngCheckOption value="x" /></tui-check-field>
      </tui-check-group>
      <tui-check-group label="Days" name="days" [ngModel]="['m']" minlength="2">
        <tui-check-field label="m"><input type="checkbox" tngCheckOption value="m" /></tui-check-field>
      </tui-check-group>
    </form>
  `,
})
class Page {}

@Component({
  imports: [FieldModule],
  template: `
    <form [tuiFieldMessages]="formMessages()">
      <tui-field label="Key" [messages]="keyMessages()"><input name="key" [ngModel]="'A'" required pattern="[a-z]+" /></tui-field>
      <tui-field label="Name"><input name="name" ngModel required /></tui-field>
      <tui-field label="Email"><input name="email" [ngModel]="'x'" email /></tui-field>
    </form>
  `,
})
class NestedPage {
  readonly formMessages = signal<FieldMessages | null>({ required: 'Needed here' });
  readonly keyMessages = signal<FieldMessages | null>({ pattern: 'Lower case only' });
}

@Injectable({ providedIn: 'root' })
class Translations {
  readonly fieldMessages = new BehaviorSubject<FieldMessages>(TR);
}

describe('field messages', () => {
  async function render<C>(component: Type<C>) {
    const fixture = TestBed.createComponent(component);
    await fixture.whenStable();

    const element: HTMLElement = fixture.nativeElement;
    fixture.debugElement.children[0].injector.get(NgForm).form.markAllAsTouched();
    await fixture.whenStable();

    return {
      fixture,
      component: fixture.componentInstance,
      errors: () => Array.from(element.querySelectorAll('tui-field, tui-check-group'))
        .map(field => field.querySelector(':scope > tui-field-info')!.textContent!.trim()),
    };
  }

  it('is English without a provider', async () => {
    const { errors } = await render(Page);

    expect(errors()).toEqual([
      'This field is required',
      'At least 3 characters are required',
      'Must be at most 120',
      'Please enter a valid email address',
      'Choose at least one',
      'Choose at least 2',
    ]);
  });

  it('takes plain messages: texts with values, functions and the texts of choices', async () => {
    TestBed.configureTestingModule({ providers: [provideFieldMessages(TR)] });

    const { errors } = await render(Page);

    expect(errors()).toEqual([
      'Bu alan zorunlu',
      'En az 3 karakter',
      'En çok 120',
      'Please enter a valid email address',
      'En az birini seçin',
      'En az 2 seçim',
    ]);
  });

  it('uses a text for characters in a group when there is none for choices', async () => {
    TestBed.configureTestingModule({ providers: [provideFieldMessages({ required: 'Zorunlu' })] });

    const { errors } = await render(Page);

    expect(errors()[4]).toBe('Zorunlu');
  });

  it('follows a signal', async () => {
    const messages = signal(TR);
    TestBed.configureTestingModule({ providers: [provideFieldMessages(messages)] });

    const { fixture, errors } = await render(Page);
    expect(errors()[0]).toBe('Bu alan zorunlu');

    messages.set({ required: 'Pflichtfeld' });
    await fixture.whenStable();
    expect(errors()[0]).toBe('Pflichtfeld');
  });

  it('takes a Promise, and is English until it resolves', async () => {
    const { promise, resolve } = Promise.withResolvers<FieldMessages>();
    TestBed.configureTestingModule({ providers: [provideFieldMessages(promise)] });

    const { fixture, errors } = await render(Page);
    expect(errors()[0]).toBe('This field is required');

    resolve(TR);
    await promise;
    await fixture.whenStable();
    expect(errors()[0]).toBe('Bu alan zorunlu');
  });

  it('follows an Observable of an injected service', async () => {
    TestBed.configureTestingModule({ providers: [provideFieldMessages(() => inject(Translations).fieldMessages)] });

    const { fixture, errors } = await render(Page);
    expect(errors()[0]).toBe('Bu alan zorunlu');

    TestBed.inject(Translations).fieldMessages.next({ required: 'Pflichtfeld' });
    await fixture.whenStable();
    expect(errors()[0]).toBe('Pflichtfeld');
  });

  it('keeps its messages and reports the error when the source fails', async () => {
    const source = new Subject<FieldMessages>();
    const handleError = vi.fn();
    TestBed.configureTestingModule({
      providers: [provideFieldMessages(source), { provide: ErrorHandler, useValue: { handleError } }],
    });

    const { fixture, errors } = await render(Page);

    source.next(TR);
    source.error(new Error('offline'));
    await fixture.whenStable();

    expect(errors()[0]).toBe('Bu alan zorunlu');
    expect(handleError).toHaveBeenCalledWith(new Error('offline'));
  });

  it('looks a text up in the field, then the form, then the app, then the defaults', async () => {
    TestBed.configureTestingModule({ providers: [provideFieldMessages({ required: 'App', pattern: 'App' })] });

    const { fixture, component, errors } = await render(NestedPage);
    expect(errors()).toEqual(['Lower case only', 'Needed here', 'Please enter a valid email address']);

    component.keyMessages.set(null);
    component.formMessages.set(null);
    await fixture.whenStable();
    expect(errors()).toEqual(['App', 'App', 'Please enter a valid email address']);
  });
});
