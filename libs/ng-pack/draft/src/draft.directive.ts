import { computed, DestroyRef, Directive, ElementRef, inject, input } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormArray, NgForm } from '@angular/forms';
import { type Draft, draft, type DraftAction, type DraftSource, type DraftState, storedDraft, type TypedFields } from '@telperion/app-kit/draft';
import { BehaviorSubject, filter, fromEvent, map, NEVER, share, startWith, Subject, switchMap } from 'rxjs';

import { Drafts } from './drafts';
import { type FieldChange, type FieldValues, FormFields } from './form-fields';
import { Submissions } from './submissions';

/** Any action: the form follows when it runs, whatever its input */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the input type is contravariant in `sent` only
type AnyAction = DraftAction<any>;

/**
 * Keeps what is typed into a template-driven form from getting lost. Its value says what the form is, for the question.
 *
 * ```html
 * <form tngDraft="Profile" [savedBy]="save" (tngValidSubmit)="save.run($event)">
 *   <input name="name" [ngModel]="profile().name" />
 *   <button>Save</button>
 * </form>
 * ```
 *
 * Something is unsaved while a field holds what the person typed and that is not what the page has put there. What the
 * page writes itself, through `[ngModel]` or a reset, counts as saved. A field that has nothing unsaved is `pristine`.
 *
 * - `savedBy`: the action that saves the form. When a run succeeds, what the form held at that submit is saved; what
 *   was typed since is not.
 * - `draftKey`: keeps the text in the store of `provideDrafts({ store })` under this key while it is typed, and puts it
 *   back when the form is there again. One key per record.
 *
 * It adds itself to the {@link Drafts} around it, which a route's `Drafts.guard()` asks.
 */
@Directive({
  selector: 'form[tngDraft]',
  exportAs: 'tngDraft',
})
export class DraftDirective {
  /** What the form is, for the question: `Profile`, `New reference` */
  readonly label = input.required<string>({ alias: 'tngDraft' });
  /** The action that saves the form: an `actionSignal`, or an `action` of `@telperion/app-kit` */
  readonly savedBy = input<AnyAction | null | undefined>(null);
  /** The key the text is kept under; none: it is not kept */
  readonly draftKey = input<string | null | undefined>(null);

  readonly #form = inject(NgForm, { self: true });
  readonly #element = inject<ElementRef<HTMLFormElement>>(ElementRef).nativeElement;
  readonly #drafts = inject(Drafts);
  readonly #submissions = new Submissions();
  /** What the page writes into a field that holds restored text */
  readonly #saved$ = new Subject<FieldValues>();

  readonly #savedBy$ = toObservable(this.savedBy).pipe(map((action): AnyAction => action ?? { started: NEVER, settled: NEVER }), share());
  readonly #typing = draft<FieldValues, unknown>({
    saved$: this.#saved$,
    savedBy: {
      started: this.#savedBy$.pipe(switchMap(({ started }) => started)),
      settled: this.#savedBy$.pipe(switchMap(({ settled }) => settled)),
    },
    sent: input => this.#submissions.take(input, FormFields.of(this.#form.form).map(({ path }) => path)),
  });
  /** The draft with the store around it, once it has a key */
  readonly #draft$ = new BehaviorSubject<Draft<FieldValues>>(this.#typing);
  /** What `#draft$` says; the constructor fills it before anybody reads it */
  readonly #state$ = new BehaviorSubject<DraftState<FieldValues>>(null!);
  readonly #state = toSignal(this.#state$, { requireSync: true });

  /** Whether the form holds typed text that is not saved */
  readonly unsaved = computed(() => this.#state().unsaved);
  /** Whether text came back from the store and is not saved, discarded or typed in since */
  readonly restored = computed(() => this.#state().restored);
  /** The restored fields whose saved value has changed since they were typed, e.g. `['title', 'address.city']` */
  readonly conflicts = computed(() => this.#state().conflicts);

  constructor() {
    const source: DraftSource = {
      state$: this.#state$,
      keep: () => this.#draft$.value.keep(),
      discard: () => this.discard(),
    };
    const destroyRef = inject(DestroyRef);
    const state = this.#draft$.pipe(
      switchMap(({ state$ }) => state$),
      map(now => ({ ...now, kept: this.#canPutBack(now) && now.kept })),
    ).subscribe(this.#state$);
    const layers = toObservable(this.draftKey).pipe(
      map(key => key || null),
      startWith(null),
    ).subscribe(key => this.#keepUnder(key));

    this.#state$.pipe(takeUntilDestroyed()).subscribe(({ typed }) => this.#markPristine(typed));
    FormFields.changes(this.#form.form).pipe(takeUntilDestroyed()).subscribe(changes => changes.forEach(change => this.#follow(change)));
    // Captured, so that it is known before a handler of the submit runs the action
    fromEvent(this.#element, 'submit', { capture: true }).pipe(
      filter(() => this.#form.status === 'VALID'),
      takeUntilDestroyed(),
    ).subscribe(() => this.#submissions.add(FormFields.values(this.#form.form)));
    this.#savedBy$.pipe(
      switchMap(action => this.#submissions.forgetIgnored(action)),
      takeUntilDestroyed(),
    ).subscribe();

    destroyRef.onDestroy(() => {
      // Before the draft ends, which writes to the store what is still waiting
      if (this.#drafts.drops(source)) this.#draft$.value.discard();

      layers.unsubscribe();
      state.unsubscribe();
      this.#draft$.value.dispose();
      this.#typing.dispose();
    });
    this.#drafts.include(source, { label: this.label }, destroyRef);
  }

  /**
   * Drops what was typed: each field gets its saved value back, and the text is removed from the store. The rows of a
   * `tngModelArray` stay as they are on the page.
   */
  discard(): void {
    const { typed } = this.#state$.value;

    this.#draft$.value.discard();

    const { value } = this.#state$.value;

    FormFields.of(this.#form.form)
      .filter(({ path, control }) => path in typed && !(control instanceof FormArray))
      .forEach(({ path, control }) => control.reset(value[path] ?? null));
  }

  /** Tells the draft what a change of a field means */
  #follow({ path, control, value, before, written, gone }: FieldChange): void {
    const { typed, sending } = this.#state$.value;
    const field = typed[path];
    const isArray = control instanceof FormArray;
    const answered = sending.includes(path as never);
    const shown = !!field && Object.is(before, field.value);
    const meanings: readonly (readonly [boolean, () => void])[] = [
      // The field left the form, or the server's answer arrives before its run has ended
      [gone || (written && answered), () => this.#typing.reset({ [path]: value })],
      [!written, () => this.#typing.edit({ [path]: value })],
      // Restored text, as this directive has just written it
      [!!field?.restored && control.dirty && Object.is(value, field.value), () => undefined],
      // The page fills in a field that has restored text: that is the saved value, and the text stays
      [!!field?.restored && !isArray && (control.dirty || !shown), () => {
        this.#saved$.next({ [path]: value });
        this.#putBack(path);
      }],
      [control.pristine, () => this.#typing.reset({ [path]: value })],
      // What the page makes of typed text, e.g. in capitals, is typed text
      [true, () => this.#typing.edit({ [path]: value })],
    ];

    meanings.find(([applies]) => applies)?.[1]();
  }

  /** Gives the text a new place in the store. Text of another record stays there and leaves the form. */
  #keepUnder(key: string | null): void {
    const { store } = this.#drafts;
    const before = this.#draft$.value;
    const next = key && store
      ? storedDraft<FieldValues>({ ...this.#typing, restore: typed => this.#restore(typed), dispose: () => undefined }, { store, key })
      : this.#typing;

    if (before !== this.#typing) {
      before.dispose();
      this.discard();
    }

    this.#draft$.next(next);
  }

  #restore(typed: TypedFields): void {
    this.#typing.restore(typed);
    FormFields.of(this.#form.form).filter(({ path }) => path in typed).forEach(({ path, control, value }) => (control instanceof FormArray
      ? this.#typing.reset({ [path]: value })
      : this.#putBack(path)));
  }

  /** Shows restored text in its field */
  #putBack(path: string): void {
    const field = this.#state$.value.typed[path];

    FormFields.of(this.#form.form).filter(other => field?.restored && other.path === path).forEach(({ control }) => {
      control.markAsDirty();
      (control as { setValue(value: unknown): void }).setValue(field.value);
    });
  }

  /** The rows of an array cannot be put back into a template, so a form with changed rows is not kept */
  #canPutBack({ typed }: DraftState<FieldValues>): boolean {
    return !FormFields.of(this.#form.form).some(({ path, control }) => control instanceof FormArray && path in typed);
  }

  /** What is saved is pristine, so that the next value the page writes there counts as saved too */
  #markPristine(typed: TypedFields): void {
    FormFields.of(this.#form.form)
      .filter(({ path, control }) => control.dirty && !(path in typed))
      .forEach(({ control }) => control.markAsPristine());
  }
}
