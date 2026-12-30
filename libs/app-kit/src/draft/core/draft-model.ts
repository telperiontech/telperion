import { isActionSuccess } from '../../action/action-result';
import type { ActionResult } from '../../action/action.types';
import type { DraftField, DraftState, TypedFields } from '../draft.types';
import { same } from './same';

type Fields = Readonly<Record<string, unknown>>;

/** A run of the saving action without an answer yet: what it sent, and the saved values as it started */
interface Flight {
  readonly input: unknown;
  readonly sent: Fields;
  readonly saved: Fields;
}

/** What a draft knows */
export interface DraftModel {
  /** Whether the saved copy is known */
  readonly known: boolean;
  readonly saved: Fields;
  readonly typed: TypedFields;
  readonly flights: readonly Flight[];
}

/** What happens to a draft */
export type DraftEvent =
  | { readonly type: 'saved'; readonly values: Fields }
  | { readonly type: 'edit'; readonly values: Fields }
  | { readonly type: 'reset'; readonly values: Fields }
  | { readonly type: 'restore'; readonly typed: TypedFields }
  | { readonly type: 'discard' }
  | { readonly type: 'started'; readonly input: unknown; readonly sent: (value: Fields) => Fields }
  | { readonly type: 'settled'; readonly result: ActionResult<unknown, unknown> };

export const emptyDraft: DraftModel = { known: false, saved: {}, typed: {}, flights: [] };

/** Folds one event into what a draft knows */
export function reduceDraft(model: DraftModel, event: DraftEvent): DraftModel {
  return withoutUnchanged(apply(model, event));
}

function apply(model: DraftModel, event: DraftEvent): DraftModel {
  const { known, saved, typed, flights } = model;

  switch (event.type) {
    case 'saved': {
      const next = { ...saved, ...event.values };

      return { ...model, known: true, saved: next, typed: mapFields(typed, (field, name) => ({ base: next[name], ...field })) };
    }
    case 'edit':
      return {
        ...model,
        typed: { ...typed, ...mapFields(event.values, (value, name) => ({
          ...(known && { base: saved[name] }),
          ...('base' in (typed[name] ?? {}) && { base: typed[name].base }),
          value,
        })) },
      };
    case 'reset':
      return {
        known: true,
        saved: { ...saved, ...event.values },
        typed: omit(typed, event.values),
        // An answer about them would be about text that is gone
        flights: flights.map(flight => ({ ...flight, sent: omit(flight.sent, event.values) })),
      };
    case 'restore':
      return { ...model, typed: { ...mapFields(event.typed, field => ({ ...field, restored: true })), ...typed } };
    case 'discard':
      return { ...model, typed: {} };
    case 'started':
      return { ...model, flights: [...flights, { input: event.input, sent: event.sent(valueOf(model)), saved }] };
    case 'settled':
      return settle(model, event.result);
  }
}

/** Ends the flight of a run: what it sent is saved if it succeeded */
function settle(model: DraftModel, result: ActionResult<unknown, unknown>): DraftModel {
  const at = model.flights.findIndex(({ input }) => input === result.input);
  const flight = model.flights[at];

  return flight
    ? {
      ...(isActionSuccess(result) ? land(model, flight) : model),
      // A run that was replaced or cancelled never answers: a later answer about the same fields stands for it
      flights: model.flights.filter((other, index) => index > at || (index < at && !Object.keys(other.sent).every(name => name in flight.sent))),
    }
    : model;
}

function land(model: DraftModel, { sent, saved: before }: Flight): DraftModel {
  // A saved copy that arrived during the run already has the server's answer, which may differ from what was sent
  const saved = { ...model.saved, ...pickFields(sent, (_, name) => same(model.saved[name], before[name])) };
  const typed = pickFields(model.typed, ({ value }, name) => !(name in sent && same(value, sent[name])));

  return { ...model, known: true, saved, typed: mapFields(typed, (field, name) => (name in sent ? { ...field, base: saved[name] } : field)) };
}

/** Typed text that equals the saved value is no change. While the saved copy is not known, nothing can be told. */
function withoutUnchanged(model: DraftModel): DraftModel {
  return { ...model, typed: pickFields(model.typed, ({ value }, name) => !model.known || !same(value, model.saved[name])) };
}

/** The state others see of a draft without a store */
export function stateOfDraft<T>(model: DraftModel): DraftState<T> {
  const { saved, typed, flights } = model;
  const names = Object.keys(typed) as DraftField<T>[];
  const sending = names.filter(name => flights.some(({ sent }) => name in sent));

  return {
    value: valueOf(model) as Partial<T>,
    changes: mapFields(typed, ({ value }) => value) as Partial<T>,
    unsaved: names.length > 0,
    pending: sending.length > 0,
    sending,
    conflicts: names.filter(name => 'base' in typed[name] && !same(typed[name].base, saved[name])),
    restored: Object.values(typed).some(({ restored }) => !!restored),
    kept: false,
    typed,
  };
}

function valueOf({ saved, typed }: DraftModel): Fields {
  return { ...saved, ...mapFields(typed, ({ value }) => value) };
}

function mapFields<V, R>(fields: Readonly<Record<string, V>>, project: (value: V, name: string) => R): Readonly<Record<string, R>> {
  return Object.fromEntries(Object.entries(fields).map(([name, value]) => [name, project(value, name)]));
}

function pickFields<V>(fields: Readonly<Record<string, V>>, keep: (value: V, name: string) => boolean): Readonly<Record<string, V>> {
  return Object.fromEntries(Object.entries(fields).filter(([name, value]) => keep(value, name)));
}

function omit<V>(fields: Readonly<Record<string, V>>, others: Fields): Readonly<Record<string, V>> {
  return pickFields(fields, (_, name) => !(name in others));
}

/** The fields among `names` that an input has by name */
export function namedFields(input: unknown, names: readonly string[]): Fields {
  const fields = Object(input) as Fields;

  return Object.fromEntries(names.filter(name => Object.hasOwn(fields, name)).map(name => [name, fields[name]]));
}

