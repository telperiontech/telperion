import { Component, provideZonelessChangeDetection, signal, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { type DraftStore, type StoredDraft } from '@telperion/app-kit/draft';
import { actionSignal, type ActionStrategy } from '@telperion/ng-pack/action-signal';
import { ModelArrayDirective, ModelItemDirective, ResetOnDirective, ValidSubmitDirective } from '@telperion/ng-pack/forms';
import { Subject } from 'rxjs';

import { DraftDirective } from './draft.directive';
import { provideDrafts } from './drafts';

interface Profile {
  name?: string;
  city?: string;
}

/** Runs the spec ends itself */
class Runs {
  readonly inputs: unknown[] = [];
  readonly answers: Subject<unknown>[] = [];

  start(input: unknown): Subject<unknown> {
    this.inputs.push(input);
    this.answers.push(new Subject());

    return this.answers[this.answers.length - 1];
  }
}

@Component({
  imports: [FormsModule, DraftDirective, ResetOnDirective, ValidSubmitDirective],
  template: `
    @if (shown()) {
      <form tngDraft="Profile" [savedBy]="save" [draftKey]="key()" [tngResetOn]="resets" (tngValidSubmit)="submit($event)">
        <input name="name" [ngModel]="profile().name" (ngModelChange)="typed($event)" />
        <div ngModelGroup="address">
          <input name="city" [ngModel]="profile().city" />
        </div>
      </form>
    }
  `,
})
class ProfileForm {
  static strategy: ActionStrategy = 'exhaust';
  readonly shown = signal(true);
  readonly key = signal<string | null>(null);
  readonly profile = signal<Profile>({ name: 'Ada', city: 'London' });
  readonly resets = new Subject<void>();
  readonly runs = new Runs();
  readonly save = actionSignal({ strategy: ProfileForm.strategy, request: (input: unknown) => this.runs.start(input) });
  readonly draft = viewChild(DraftDirective);

  submit: (value: unknown) => void = value => this.save.run(value);
  typed: (value: string) => void = () => undefined;
}

@Component({
  imports: [FormsModule, DraftDirective, ModelArrayDirective, ModelItemDirective],
  template: `
    <form tngDraft="Options" draftKey="options">
      <div tngModelArray="options" [tngModelArrayItems]="options()" #rows="tngModelArray">
        @for (option of rows.items(); track option) {
          <fieldset tngModelItem><input name="name" [ngModel]="option.name" /></fieldset>
        }
      </div>
    </form>
  `,
})
class OptionsForm {
  readonly options = signal([{ name: 'Red' }, { name: 'Blue' }]);
  readonly draft = viewChild.required(DraftDirective);
  readonly rows = viewChild.required<ModelArrayDirective<{ name: string }>>('rows');
}

describe('[tngDraft]', () => {
  const memory = () => {
    const kept: Record<string, StoredDraft> = {};
    const store: DraftStore = {
      read: key => kept[key] ?? null,
      write: (key, draft) => {
        delete kept[key];
        Object.assign(kept, draft && { [key]: draft });
      },
    };

    return { kept, store };
  };

  async function render<T>(component: new () => T, store?: DraftStore) {
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection(), provideDrafts({ store })] });

    const fixture = TestBed.createComponent(component);
    const settle = async () => {
      await fixture.whenStable();
      await new Promise(resolve => setTimeout(resolve));
      await fixture.whenStable();
    };
    const input = (index: number) => (fixture.nativeElement as HTMLElement).querySelectorAll('input')[index];
    const type = async (index: number, text: string) => {
      input(index).value = text;
      input(index).dispatchEvent(new Event('input'));
      await settle();
    };
    const submit = async () => {
      (fixture.nativeElement as HTMLElement).querySelector('form')!.dispatchEvent(new Event('submit'));
      await settle();
    };

    await settle();

    return { page: fixture.componentInstance, fixture, settle, input, type, submit };
  }

  afterEach(() => (ProfileForm.strategy = 'exhaust'));

  it('is unsaved while a field holds what was typed', async () => {
    const { page, type } = await render(ProfileForm);

    expect(page.draft()!.unsaved()).toBe(false);
    await type(0, 'Grace');
    expect(page.draft()!.unsaved()).toBe(true);
    await type(0, 'Ada');
    expect(page.draft()!.unsaved()).toBe(false);
    await type(1, '');
    expect(page.draft()!.unsaved()).toBe(true);
  });

  it('takes what the page writes as saved, also next to typed text', async () => {
    const { page, type, settle } = await render(ProfileForm);

    page.profile.set({ name: 'Ada', city: 'Paris' });
    await settle();
    expect(page.draft()!.unsaved()).toBe(false);
    await type(0, 'Grace');
    page.profile.set({ name: 'Ada', city: 'Rome' });
    await settle();
    expect(page.draft()!.unsaved()).toBe(true);
    await type(0, 'Ada');
    expect(page.draft()!.unsaved()).toBe(false);
    // Typed back, so it is the page's again
    page.profile.set({ name: 'Ada L.', city: 'Rome' });
    await settle();
    expect(page.draft()!.unsaved()).toBe(false);
  });

  it('stays unsaved when the page writes typed text differently', async () => {
    const { page, type, input } = await render(ProfileForm);

    page.typed = value => page.profile.set({ name: value.toUpperCase(), city: 'London' });
    await type(0, 'grace');
    expect(input(0).value).toBe('GRACE');
    expect(page.draft()!.unsaved()).toBe(true);
  });

  it('is saved once the action succeeds, up to what was typed since', async () => {
    const { page, type, submit, settle } = await render(ProfileForm);

    await type(0, 'Grace');
    await submit();
    expect(page.draft()!.unsaved()).toBe(true);
    await type(1, 'Paris');
    page.runs.answers[0].complete();
    await settle();
    expect(page.draft()!.unsaved()).toBe(true);
    await type(1, 'London');
    expect(page.draft()!.unsaved()).toBe(false);
  });

  it.each<[string, (page: ProfileForm) => (value: unknown) => void]>([
    ['another shape', page => value => page.save.run({ id: 1, change: value })],
    ['one value', page => value => page.save.run((value as Profile).name)],
    ['a changed value', page => value => page.save.run({ ...(value as Profile), name: 'changed' })],
    ['nothing', page => () => page.save.run(undefined)],
  ])('is saved when the action got %s', async (_, submitWith) => {
    const { page, type, submit, settle } = await render(ProfileForm);

    page.submit = submitWith(page);
    await type(0, 'Grace ');
    await submit();
    page.runs.answers[0].complete();
    await settle();
    expect(page.draft()!.unsaved()).toBe(false);
  });

  it('shows the answer of the server as saved, before or after the run ends', async () => {
    const { page, type, submit, settle, input } = await render(ProfileForm);

    await type(0, 'cli');
    await submit();
    page.profile.set({ name: 'CLI', city: 'London' });
    await settle();
    page.runs.answers[0].complete();
    await settle();
    expect(input(0).value).toBe('CLI');
    expect(page.draft()!.unsaved()).toBe(false);

    await type(0, 'api');
    await submit();
    page.runs.answers[1].complete();
    await settle();
    page.profile.set({ name: 'API', city: 'London' });
    await settle();
    expect(page.draft()!.unsaved()).toBe(false);
  });

  it('keeps typed text unsaved when saving fails and the page writes another field then', async () => {
    const { page, type, submit, settle } = await render(ProfileForm);

    await type(0, 'Grace');
    await submit();
    page.runs.answers[0].error(new Error('No'));
    await settle();
    expect(page.draft()!.unsaved()).toBe(true);
    page.profile.set({ name: 'Ada', city: 'Rome' });
    await settle();
    expect(page.draft()!.unsaved()).toBe(true);
  });

  it('takes from a waiting run what was submitted for it', async () => {
    ProfileForm.strategy = 'concat';

    const { page, type, submit, settle } = await render(ProfileForm);

    page.submit = value => page.save.run((value as Profile).name);
    page.save.run('something else');
    await type(0, 'Grace');
    await submit();
    await type(0, 'Grace H.');
    page.runs.answers[0].complete();
    await settle();
    page.runs.answers[1].complete();
    await settle();
    expect(page.draft()!.unsaved()).toBe(true);
    await type(0, 'Grace');
    expect(page.draft()!.unsaved()).toBe(false);
  });

  it('does not take a later run for a submit the action ignored', async () => {
    const { page, type, submit, settle } = await render(ProfileForm);

    page.save.run('something else');
    await type(0, 'Grace');
    await submit();
    page.runs.answers[0].complete();
    await settle();
    page.save.run('something else');
    page.runs.answers[1].complete();
    await settle();
    expect(page.runs.inputs).toHaveLength(2);
    expect(page.draft()!.unsaved()).toBe(true);
  });

  it('has nothing unsaved after a reset, also when the save ends after it', async () => {
    const { page, type, submit, settle } = await render(ProfileForm);

    await type(0, 'Grace');
    await submit();
    page.resets.next();
    await settle();
    expect(page.draft()!.unsaved()).toBe(false);
    page.runs.answers[0].complete();
    await settle();
    await type(0, 'Grace');
    expect(page.draft()!.unsaved()).toBe(true);
  });

  it('gives the fields their saved values back when it is discarded', async () => {
    const { page, type, input, settle } = await render(ProfileForm);

    await type(0, 'Grace');
    await type(1, 'Paris');
    page.draft()!.discard();
    await settle();
    expect([input(0).value, input(1).value]).toEqual(['Ada', 'London']);
    expect(page.draft()!.unsaved()).toBe(false);
  });

  it('counts added, removed and changed rows', async () => {
    const { page, type, settle } = await render(OptionsForm);

    expect(page.draft().unsaved()).toBe(false);
    page.rows().add({ name: 'Green' });
    await settle();
    expect(page.draft().unsaved()).toBe(true);
    page.rows().remove(page.rows().items()[2]);
    await settle();
    expect(page.draft().unsaved()).toBe(false);
    page.options.set([{ name: 'Red' }]);
    await settle();
    expect(page.draft().unsaved()).toBe(false);
    await type(0, 'Pink');
    expect(page.draft().unsaved()).toBe(true);
  });

  describe('with a store', () => {
    const written = () => new Promise(resolve => setTimeout(resolve, 350));

    it('keeps the text and puts it back when the form is there again', async () => {
      const { kept, store } = memory();
      const { page, type, settle, input } = await render(ProfileForm, store);

      page.key.set('profile-1');
      await settle();
      await type(0, 'Grace');
      page.shown.set(false);
      await settle();
      expect(kept).toEqual({ 'profile-1': { fields: { name: { value: 'Grace', base: 'Ada' } } } });

      page.shown.set(true);
      await settle();
      expect(input(0).value).toBe('Grace');
      expect(page.draft()!.restored()).toBe(true);
      expect(page.draft()!.conflicts()).toEqual([]);

      page.draft()!.discard();
      await settle();
      expect(input(0).value).toBe('Ada');
      expect(page.draft()!.restored()).toBe(false);
      expect(kept).toEqual({});
    });

    it('puts text back over values that load later, and names those that changed', async () => {
      const { kept, store } = memory();
      const { page, settle, input } = await render(ProfileForm, store);

      kept['profile-1'] = { fields: { name: { value: 'Grace', base: 'Ada' }, 'address.city': { value: 'Paris', base: 'London' } } };
      page.shown.set(false);
      page.profile.set({});
      page.key.set('profile-1');
      await settle();
      page.shown.set(true);
      await settle();
      page.profile.set({ name: 'Ada', city: 'Rome' });
      await settle();
      expect([input(0).value, input(1).value]).toEqual(['Grace', 'Paris']);
      expect(page.draft()!.conflicts()).toEqual(['address.city']);
      expect(page.draft()!.unsaved()).toBe(true);
    });

    it('removes the text once it is saved', async () => {
      const { kept, store } = memory();
      const { page, type, submit, settle } = await render(ProfileForm, store);

      page.key.set('profile-1');
      await settle();
      await type(0, 'Grace');
      await written();
      expect(kept).toHaveProperty('profile-1');
      await submit();
      page.runs.answers[0].complete();
      await settle();
      expect(kept).toEqual({});
    });

    it('leaves the text of one record behind when the form shows another', async () => {
      const { kept, store } = memory();
      const { page, type, settle, input } = await render(ProfileForm, store);

      page.key.set('profile-1');
      await settle();
      await type(0, 'Grace');
      page.key.set('profile-2');
      page.profile.set({ name: 'Linus', city: 'London' });
      await settle();
      expect(input(0).value).toBe('Linus');
      expect(page.draft()!.unsaved()).toBe(false);
      expect(Object.keys(kept)).toEqual(['profile-1']);

      page.key.set('profile-1');
      page.profile.set({ name: 'Ada', city: 'London' });
      await settle();
      expect(input(0).value).toBe('Grace');
    });
  });
});
