import { type AbstractControl, FormArray, type FormControl, FormGroup } from '@angular/forms';
import { jsonEqual } from '@telperion/js-utils/object/json-equal';
import { oneByOne } from '@telperion/rx-utils/operators/one-by-one';
import { defer, map, type Observable, scan, tap } from 'rxjs';

/** The values of a form by the path of their field: `{ 'address.city': 'Ankara' }` */
export type FieldValues = Readonly<Record<string, unknown>>;

/** What a field of a form is after a change */
export interface FormField {
  readonly path: string;
  /** A control, or a list of rows (`tngModelArray`), which is one field */
  readonly control: FormControl | FormArray;
  readonly value: unknown;
}

/** A field that changed */
export interface FieldChange extends FormField {
  /** The value it had; left out for a field that is new */
  readonly before?: unknown;
  /** Whether code wrote it, such as a bound `[ngModel]`, and not the person */
  readonly written: boolean;
  /** Whether the field left the form */
  readonly gone: boolean;
}

/** Reads a template-driven form as flat fields, and tells what the person typed from what the page wrote. */
export class FormFields {
  /** The fields of a form as they are now, those of disabled controls too */
  static of(group: FormGroup, prefix = ''): readonly FormField[] {
    return Object.entries<AbstractControl>(group.controls).flatMap(([name, control]) => (control instanceof FormGroup
      ? FormFields.of(control, `${prefix}${name}.`)
      : [{ path: prefix + name, control: control as FormControl | FormArray, value: FormFields.#valueOf(control) }]));
  }

  static values(group: FormGroup): FieldValues {
    return Object.fromEntries(FormFields.of(group).map(({ path, value }) => [path, value]));
  }

  /** The fields that `input` has, by path */
  static named(input: unknown, paths: readonly string[]): FieldValues {
    return Object.fromEntries(paths.flatMap(path => {
      const names = path.split('.');
      const owner = names.slice(0, -1).reduce<unknown>((value, name) => Object(value)[name], input);
      const last = names[names.length - 1];

      return Object.hasOwn(Object(owner), last) ? [[path, Object(owner)[last]]] : [];
    }));
  }

  /** The fields that changed, at each change of the form's value */
  static changes(group: FormGroup): Observable<readonly FieldChange[]> {
    return defer(() => {
      const watched = new WeakSet<AbstractControl>();
      const written = new Set<AbstractControl>();
      // Angular calls these for a value that has to be shown, so for each one that was not typed
      const watch = (control: FormControl) => {
        watched.add(control);
        written.add(control);
        control.registerOnChange(() => written.add(control));
      };

      return group.valueChanges.pipe(
        // A subscriber may write into the form itself
        oneByOne(),
        map(() => FormFields.of(group)),
        tap(fields => fields.flatMap(({ control }) => FormFields.#leaves(control)).filter(leaf => !watched.has(leaf)).forEach(watch)),
        scan(({ now }, fields) => FormFields.#compare(now, fields, written), { now: [] as readonly FormField[], changes: [] as readonly FieldChange[] }),
        tap(() => written.clear()),
        map(({ changes }) => changes),
      );
    });
  }

  static #compare(before: readonly FormField[], now: readonly FormField[], written: ReadonlySet<AbstractControl>) {
    const old = new Map(before.map(field => [field.path, field]));
    const paths = new Set(now.map(({ path }) => path));
    const isWritten = ({ control, path }: FormField) => old.get(path)?.control !== control
      // Rows the page takes away write nothing; those the person adds or removes make the array dirty
      || (control instanceof FormArray && control.pristine)
      || FormFields.#leaves(control).some(leaf => written.has(leaf));

    return {
      now,
      changes: [
        ...before.filter(({ path }) => !paths.has(path)).map((field): FieldChange => ({ ...field, value: undefined, before: field.value, written: true, gone: true })),
        ...now
          .map((field): FieldChange => ({ ...field, ...(old.has(field.path) && { before: old.get(field.path)?.value }), written: isWritten(field), gone: false }))
          .filter(change => (change.written && !(change.control instanceof FormArray)) || !FormFields.#unchanged(change)),
      ],
    };
  }

  static #unchanged({ control, value, before }: FieldChange): boolean {
    return control instanceof FormArray ? jsonEqual(value, before) : Object.is(value, before);
  }

  static #valueOf(control: AbstractControl): unknown {
    return control instanceof FormArray ? control.getRawValue() : control.value;
  }

  static #leaves(control: AbstractControl): readonly FormControl[] {
    return control instanceof FormGroup || control instanceof FormArray
      ? Object.values<AbstractControl>(control.controls).flatMap(FormFields.#leaves)
      : [control as FormControl];
  }
}
