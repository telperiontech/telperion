import { signal, Signal } from '@lit-labs/signals';
import type { PropertyDeclaration, ReactiveElement } from 'lit';
import { property, type PropertyDecorator } from 'lit/decorators.js';

/**
 * Lit's property options, and how a written value is stored
 *
 * @template T The property's type
 */
export interface SignalPropertyOptions<T = unknown> extends Omit<PropertyDeclaration<T>, 'noAccessor'> {
  /**
   * Turns a written value into the one the property holds, e.g. `value => value ?? ''` for a removed attribute,
   * which writes `null`. The initial value does not go through it.
   */
  readonly normalize?: (value: T | null | undefined) => T;
}

/** The two halves of a property, called on the element */
interface Accessors {
  get(this: ReactiveElement): unknown;
  set(this: ReactiveElement, value: unknown): void;
}

/** A property of a class, held in one signal per element that starts with what `initial` gives */
function heldInSignals<T>(initial: Pick<PropertyDescriptor, 'get'>, { normalize, hasChanged }: SignalPropertyOptions<T>): Accessors {
  const signals = new WeakMap<ReactiveElement, ReturnType<typeof signal<T>>>();
  const equals = (old: T, value: T) => (hasChanged ? !hasChanged(value, old) : Object.is(value, old));
  const signalOf = (element: ReactiveElement) => {
    const held = signals.get(element) ?? signal<T>(initial.get?.call(element), { equals });

    signals.set(element, held);

    return held;
  };

  return {
    get() {
      return signalOf(this).get();
    },
    set(value) {
      signalOf(this).set(normalize ? normalize(value as T) : (value as T));
    },
  };
}

/** Lit reads the property on every write; without this an effect that writes it would depend on it */
function writtenUntracked({ get, set }: Accessors): Accessors {
  return {
    get,
    set(value) {
      Signal.subtle.untrack(() => set.call(this, value));
    },
  };
}

/**
 * Lit's `@property()` with its value in a signal, so that `computed`, effects and other elements follow it:
 *
 * ```ts
 * class MeterElement extends SignalLitElement {
 *   @signalProperty({ type: Number }) value = 0;
 *   @signalProperty<string>({ normalize: label => label ?? '' }) label = '';
 *
 *   readonly #text = computed(() => `${this.label}: ${this.value}`);
 * }
 * ```
 *
 * It replaces a private signal with a getter and a setter around it. A property needs that pair still when it reads
 * as something else than what was written (a key that falls back to the label), or accepts a wider type than it returns.
 *
 * Works as `@property()` does: on fields with `experimentalDecorators` and `useDefineForClassFields: false`, and on
 * `accessor` with either kind of decorators.
 *
 * @param options Lit's property options and `normalize`
 */
export function signalProperty<T>(options: SignalPropertyOptions<T> = {}): PropertyDecorator {
  const { normalize: _, ...declaration } = options;
  const lit = property(declaration as PropertyDeclaration) as (...args: unknown[]) => Accessors;
  const standard = (target: Accessors, context: DecoratorContext) => {
    const held = heldInSignals(target, options);
    const decorated = { ...held, ...lit(held, context) };

    return { ...decorated, ...writtenUntracked(decorated) };
  };
  const legacy = (prototype: object, name: PropertyKey, descriptor: PropertyDescriptor = {}) => {
    const place = { configurable: true, enumerable: true };

    Object.defineProperty(prototype, name, { ...heldInSignals(descriptor, options), ...place });

    const decorated = { ...writtenUntracked(lit(prototype, name)), ...place };

    Object.defineProperty(prototype, name, decorated);

    return decorated;
  };

  return ((target: never, context: never, descriptor?: PropertyDescriptor) =>
    typeof context === 'object' ? standard(target, context) : legacy(target, context, descriptor)) as PropertyDecorator;
}
