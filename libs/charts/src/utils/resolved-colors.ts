import { abortableGenerator } from '@telperion/js-utils/async-iterator/abortable-generator';
import { AbortableQueue } from '@telperion/js-utils/async-iterator/abortable-queue';

/** A custom property that holds a colour, e.g. `--tpc-grid` */
export type ColorPropertyName = `--${string}`;

/**
 * The colours in custom properties as absolute colours (`rgb(…)`, `oklab(…)`), as `host` sees them, again whenever
 * one changes: a theme, `color-scheme`, a stylesheet, or the text colour a `currentColor` mix follows.
 *
 * `cssValues` from `@telperion/dom-utils` resolves a registered `<color>` property, but browsers keep a
 * `currentColor` in it unresolved (`color-mix(in oklab, currentcolor 12%, …)`), which a canvas in a worker cannot
 * paint, and a change of the text colour does not change that value. This probe reads each property through the
 * `color` of an invisible element instead, which is always absolute and transitions when anything it depends on
 * changes. An unset property is `transparent`.
 */
export class ResolvedColors {
  /** Marks the probe, for styles that must skip it and for tests */
  static readonly ATTRIBUTE = 'data-tpc-colors';

  /** Hides the probe and keeps it out of layout; 1px so a ResizeObserver hears it being shown again */
  static readonly #STYLE: Readonly<Record<string, string>> = Object.freeze({
    position: 'absolute',
    'inset-block-start': '0',
    'inset-inline-start': '0',
    'inline-size': '1px',
    'block-size': '1px',
    overflow: 'hidden',
    visibility: 'hidden',
    'pointer-events': 'none',
    contain: 'strict',
  });

  /** Iterates the resolved colours with `for await` until `signal` aborts */
  static observe<const N extends ColorPropertyName>(host: Element | ShadowRoot, names: readonly N[], { signal }: { signal?: AbortSignal } = {}): AsyncGenerator<Readonly<Record<N, string>>, void, undefined> {
    return abortableGenerator(signal, ended => ResolvedColors.#observe(host, names, ended));
  }

  static #observe<N extends ColorPropertyName>(host: Element | ShadowRoot, names: readonly N[], ended: AbortSignal): AsyncIterable<Readonly<Record<N, string>>> {
    const probe = ResolvedColors.#create(host.ownerDocument, names);
    const queue = new AbortableQueue<Readonly<Record<N, string>>>({ signal: ended, latestOnly: true });
    const read = () => probe.getAnimations({ subtree: true }).length === 0 && queue.push(ResolvedColors.#read(probe, names));
    const shown = new ResizeObserver(read);

    ['transitionrun', 'transitionstart', 'transitionend', 'transitioncancel'].forEach(type => probe.addEventListener(type, event => event.stopPropagation(), { signal: ended }));
    probe.addEventListener('transitionend', read, { signal: ended });
    ended.addEventListener('abort', () => (shown.disconnect(), probe.remove()), { once: true });
    host.append(probe);
    shown.observe(probe);
    read();

    return ResolvedColors.#distinct(queue, values => names.map(name => values[name]).join('\n'));
  }

  /** One child per property, coloured by it, with a 1ms colour transition */
  static #create(document: Document, names: readonly ColorPropertyName[]): HTMLElement {
    const probe = document.createElement('span');

    probe.setAttribute(ResolvedColors.ATTRIBUTE, '');
    probe.setAttribute('aria-hidden', 'true');
    Object.entries(ResolvedColors.#STYLE).forEach(([property, value]) => probe.style.setProperty(property, value, 'important'));
    probe.append(
      ...names.map(name => {
        const swatch = document.createElement('span');

        swatch.style.setProperty('color', `var(${name}, transparent)`, 'important');
        swatch.style.setProperty('transition', 'color 1ms linear', 'important');

        return swatch;
      }),
    );

    return probe;
  }

  static #read<N extends ColorPropertyName>(probe: Element, names: readonly N[]): Readonly<Record<N, string>> {
    return Object.fromEntries(names.map((name, index) => [name, getComputedStyle(probe.children[index] as Element).color])) as Record<N, string>;
  }

  static async *#distinct<T>(values: AsyncIterable<T>, key: (value: T) => string): AsyncGenerator<T, void, undefined> {
    let previous: string | undefined;

    for await (const value of values) {
      if (key(value) === previous) continue;
      previous = key(value);
      yield value;
    }
  }
}
