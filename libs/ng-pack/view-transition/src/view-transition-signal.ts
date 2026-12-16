import {
  afterNextRender,
  computed,
  DOCUMENT,
  inject,
  Injector,
  type Signal,
  untracked,
  type WritableSignal,
} from '@angular/core';

/**
 * Options of {@link viewTransitionSignal}
 */
export interface ViewTransitionSignalOptions<T> {
  /**
   * The view transition types of a change, for `:active-view-transition-type(…)` in the styles,
   * e.g. `(from, to) => [to ? 'open' : 'close']`. Defaults to none.
   */
  types?: (from: T, to: T) => readonly string[];
  /**
   * Injector to read the `Document` from and to wait for the render with, outside an injection context
   */
  injector?: Injector;
}

/**
 * The signal {@link viewTransitionSignal} returns: reads like its source, and writes to it inside a
 * view transition.
 */
export interface ViewTransitionSignal<T> extends Signal<T> {
  /** Writes `value` to the source inside a view transition */
  set(value: T): void;
  /** Writes `fn` of the current value to the source inside a view transition */
  update(fn: (value: T) => T): void;
}

/**
 * A writable signal whose every write is a view transition: the browser takes a picture of the page,
 * the value is written to `source`, Angular renders the new state, and then the browser animates from
 * the old picture to the new page (`::view-transition-old(…)` / `::view-transition-new(…)`).
 *
 * Reading it reads `source`. Where `document.startViewTransition` is missing (older browsers, the
 * server), a write just writes. Where view transition types are missing (Chrome before 125), the
 * transition runs without them.
 *
 * Call it in an injection context, or pass an `injector`.
 *
 * @example
 * ```ts
 * import { viewTransitionSignal } from '@telperion/ng-pack/view-transition';
 *
 * export class Board {
 *   // <button (click)="editing.set(!editing())">Edit</button>
 *   readonly editing = viewTransitionSignal(signal(false), { types: (_, editing) => [editing ? 'edit' : 'view'] });
 * }
 * ```
 *
 * @param source The signal that holds the value
 * @param options The types of a change and the injector
 * @returns The signal, writing to `source` inside a view transition
 */
export function viewTransitionSignal<T>(
  source: WritableSignal<T>,
  { types = () => [], injector = inject(Injector) }: ViewTransitionSignalOptions<T> = {},
): ViewTransitionSignal<T> {
  const document = injector.get(DOCUMENT);
  const set = (value: T): void =>
    startViewTransition(
      document,
      () => {
        source.set(value);

        return rendered(injector);
      },
      types(untracked(source), value),
    );

  return Object.assign(
    computed(() => source()),
    { set, update: (fn: (value: T) => T) => set(fn(untracked(source))) },
  );
}

/**
 * Runs `update` inside a view transition of the given types: the one place that tells a browser with
 * view transitions (and with types) from one without, which runs `update` at once.
 */
function startViewTransition(document: Document, update: () => Promise<void>, types: readonly string[]): void {
  const transition: TypedTransition = document.startViewTransition?.(update) ?? runAtOnce(update);

  types.forEach(type => transition.types?.add(type));
}

/** A view transition as far as {@link startViewTransition} uses it: no `types` before Chrome 125 */
interface TypedTransition {
  readonly types?: Pick<Set<string>, 'add'>;
}

/** The transition of a browser without view transitions: `update` runs at once */
function runAtOnce(update: () => Promise<void>): TypedTransition {
  void update();

  return {};
}

/** Resolves after Angular's next render, i.e. once the DOM shows the state just written */
function rendered(injector: Injector): Promise<void> {
  return new Promise(resolve => afterNextRender({ read: () => resolve() }, { injector }));
}
