import type { Observable } from 'rxjs';

import type { Action } from '../action/action.types';

/** The name of a field of the draft */
export type DraftField<T> = keyof T & string;

/** A field that holds what the person typed */
export interface TypedField {
  /** What they typed */
  readonly value: unknown;
  /** The saved value they started from; left out while the saved copy is not known yet */
  readonly base?: unknown;
  /** Whether it came back from a store (`storedDraft`) and was not typed in since */
  readonly restored?: boolean;
}

/** The typed fields by name: what a store keeps of a draft */
export type TypedFields = Readonly<Record<string, TypedField>>;

/**
 * How long a draft is kept outside the page it is typed in: not at all, until the tab or app closes (`session`), or
 * also after that (`permanent`)
 */
export type DraftKept = false | 'session' | 'permanent';

/** The state of a draft */
export interface DraftState<T> {
  /** The working copy: the saved values with the typed ones over them */
  readonly value: Partial<T>;
  /** The typed values that differ from the saved ones */
  readonly changes: Partial<T>;
  /** Whether there are any */
  readonly unsaved: boolean;
  /** Whether what is unsaved is being saved, or being written to a store */
  readonly pending: boolean;
  /** The fields that were sent and have no answer yet */
  readonly sending: readonly DraftField<T>[];
  /** The typed fields whose saved value has changed since the person started typing, e.g. by a colleague */
  readonly conflicts: readonly DraftField<T>[];
  /** Whether some of the typed text came back from a store. A field does not count anymore once it is typed in again. */
  readonly restored: boolean;
  /** Whether everything typed is kept in a store, and for how long */
  readonly kept: DraftKept;
  /** The typed fields with the saved values they started from: what a store keeps */
  readonly typed: TypedFields;
}

/** What a draft follows of the action that saves it: an `action`, an `actionSignal`, anything with these two */
export type DraftAction<Input> = Pick<Action<Input, unknown>, 'started' | 'settled'>;

/** Options of `draft` */
export interface DraftOptions<T, Input> {
  /**
   * The saved copy: the record as the server has it, or the fields of it this draft is about. A new one updates the
   * fields nobody typed in. Fields it leaves out stay as they were; `null` and `undefined` mean it is not known yet.
   *
   * @default an empty one: something new is being written
   */
  saved$?: Observable<Partial<T> | null | undefined>;

  /**
   * The action that saves the draft. The draft starts nothing, it only follows: what a run sent is saved once the run
   * succeeds, what was typed since stays unsaved, and a failed run changes nothing.
   */
  savedBy?: DraftAction<Input>;

  /**
   * Which values a run sent
   *
   * @default the fields of the draft that the input has by name. Fields the input does not name stay unsaved, so an
   * action that saves other things too never makes typed text count as saved.
   * @param input The input of the run
   * @param value The working copy as the run starts
   */
  sent?: (input: Input, value: Partial<T>) => Partial<T>;
}

/**
 * What somebody typed and has not saved: the difference between a saved copy and the working copy, field by field.
 * Its methods work when passed around detached.
 */
export interface Draft<T> {
  /** Emits the state now and after every change. Completes with `dispose()`. */
  readonly state$: Observable<DraftState<T>>;
  /** The working copy: `value` of the state */
  readonly value$: Observable<Partial<T>>;
  /** What is not saved: `changes` of the state */
  readonly changes$: Observable<Partial<T>>;

  /** The person typed these values. One that equals the saved value is no change. */
  edit(values: Partial<T>): void;

  /** Drops what was typed: the working copy is the saved copy again. */
  discard(): void;

  /** These fields were replaced from outside and are saved as they are now; what was typed in them is gone. */
  reset(values: Partial<T>): void;

  /** Puts typed fields back, e.g. from a store. What was typed here in the meantime wins. */
  restore(typed: TypedFields): void;

  /** Writes what is typed to the store now instead of in a moment. Does nothing for a draft without a store. */
  keep(): void;

  /** Ends the draft: it follows nothing anymore. What is typed stays in its store. */
  dispose(): void;
}
