import { abortableGenerator } from '@telperion/js-utils/async-iterator/abortable-generator';
import { AbortableQueue } from '@telperion/js-utils/async-iterator/abortable-queue';

/**
 * The name of a custom property, e.g. `--chart-1`
 */
export type CssPropertyName = `--${string}`;

/**
 * The computed values of the observed custom properties, by name
 */
export type CssValues<N extends CssPropertyName> = Readonly<Record<N, string>>;

/**
 * Options of {@link cssValues}
 */
export interface CssValuesOptions {
  /**
   * Ends the iteration when aborted, even while it waits for the next change, and removes the probe
   */
  signal?: AbortSignal;

  /**
   * The syntax the properties are registered with. A registered property has a computed value
   * (`var()`, `color-mix()` and `light-dark()` resolved); an unregistered one gives its raw text.
   *
   * @default '<color>'
   */
  syntax?: string;

  /**
   * The value of a property that is not set; required by `CSS.registerProperty` for every syntax but `*`
   *
   * @default 'transparent'
   */
  initialValue?: string;
}

/**
 * Iterates the computed values of custom properties with `for await`, as an element sees them: the first
 * value at once, then again whenever any of them changes (a theme switch by an attribute or class, a
 * `prefers-color-scheme` change, a `color-scheme` that flips `light-dark()`, a stylesheet that is added).
 * Use it to give a canvas the colours of the page's CSS, which a canvas cannot read itself.
 *
 * - Each property is registered with `CSS.registerProperty` (`inherits: true`), so its computed value is
 *   resolved, e.g. `rgb(…)` or `oklab(…)` instead of `color-mix(in oklab, var(--a), …)`. A property already
 *   registered (by an earlier call or an `@property` rule) keeps its registration, which must inherit too.
 * - Changes are heard without polling or a `MutationObserver`: a probe element (an empty, invisible,
 *   `aria-hidden` `<span>`) is appended to `host` with a 1 ms transition on the properties, and the browser
 *   fires `transitionend` on it when a value changes. The probe has its own transition, so the host's own
 *   transitions are left alone, and its transition events stop at the probe, so the host's
 *   `transitionend` listeners never see them (listeners in the capture phase still do). A page's
 *   `transition: none !important` for reduced motion does not reach it either, since the probe sets its
 *   transition inline with `!important`.
 * - `host` is where the values are read and where the probe goes, so it must be able to hold a rendered
 *   child: pass the chart's element or its shadow root, not the `<canvas>` itself (whose children are not rendered).
 *   The probe is a child of `host`, so selectors such as `:empty` or `> :last-child` see it.
 * - A host that is not rendered (`display: none` on it or an ancestor) runs no transitions: its values are
 *   read again when it is shown, through a `ResizeObserver` on the probe, which is 1 px for that reason.
 * - Only the latest values are kept while the loop body runs, and values equal to the last ones are skipped.
 * - Aborting `signal`, `break` and `return()` end it at once and remove the probe.
 *
 * ```ts
 * import { cssValues } from '@telperion/dom-utils/style/css-values';
 *
 * // .chart { --chart-1: var(--tp-color-primary-500); --chart-2: var(--tp-color-secondary-300); }
 * for await (const colors of cssValues(chart.shadowRoot, ['--chart-1', '--chart-2'], { signal })) {
 *   draw(canvas.getContext('2d'), colors['--chart-1'], colors['--chart-2']);
 * }
 * ```
 *
 * @param host The element (or shadow root) whose values are read
 * @param names The custom properties to observe
 * @param options The signal that ends the iteration, and the syntax the properties are registered with
 * @returns An async generator of the values
 */
export function cssValues<const N extends CssPropertyName>(
  host: Element | ShadowRoot,
  names: readonly N[],
  { signal, syntax = '<color>', initialValue = 'transparent' }: CssValuesOptions = {},
): AsyncGenerator<CssValues<N>, void, undefined> {
  names.forEach(name => CssValueProbe.register(name, syntax, initialValue));

  return abortableGenerator(signal, ended => CssValueProbe.observe(host, names, ended));
}

/** The probe element that hears changes of custom properties through a transition of its own */
class CssValueProbe {
  /** Marks the probe, for styles that must skip it and for tests */
  static readonly ATTRIBUTE = 'data-tp-css-values';

  /** The transition events, stopped at the probe */
  static readonly #EVENTS: readonly string[] = Object.freeze(['transitionrun', 'transitionstart', 'transitionend', 'transitioncancel']);

  /** Hides the probe and keeps it out of layout; every declaration is `!important` */
  static readonly #STYLE: Readonly<Record<string, string>> = Object.freeze({
    position: 'absolute',
    // At the top-left of its containing block, so it never adds to a scroll container's overflow
    'inset-block-start': '0',
    'inset-inline-start': '0',
    // 1 px, not 0: its size changes when it starts or stops being rendered, which a ResizeObserver hears
    'inline-size': '1px',
    'block-size': '1px',
    overflow: 'hidden',
    visibility: 'hidden',
    'pointer-events': 'none',
    contain: 'strict',
    'transition-duration': '1ms',
    'transition-delay': '0s',
    'transition-timing-function': 'linear',
    // Longhands, so an engine without `transition-behavior` drops only this one; lets non-interpolable syntaxes transition too
    'transition-behavior': 'allow-discrete',
  });

  /**
   * Registers a property as inherited; one already registered (`InvalidModificationError`) keeps its
   * registration. Does nothing where the Properties and Values API is missing (jsdom).
   */
  static register(name: CssPropertyName, syntax: string, initialValue: string): void {
    try {
      globalThis.CSS?.registerProperty?.({ name, syntax, inherits: true, initialValue });
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'InvalidModificationError')) throw error;
    }
  }

  /**
   * Appends a probe to `host` and gives the values it sees, until `ended` aborts and removes it
   */
  static observe<N extends CssPropertyName>(host: Element | ShadowRoot, names: readonly N[], ended: AbortSignal): AsyncIterable<CssValues<N>> {
    const probe = CssValueProbe.#create(host.ownerDocument, names);
    const queue = new AbortableQueue<CssValues<N>>({ signal: ended, latestOnly: true });
    // While the probe's transition runs, its values are in between (Firefox gives them as `color(srgb …)`): a read
    // then (the ResizeObserver's) is skipped, and the transition's end reads the final ones
    const read = () => CssValueProbe.#settled(probe) && queue.push(CssValueProbe.#read(probe, names));

    // The probe's transition events are its own: they do not bubble to the host's listeners
    CssValueProbe.#EVENTS.forEach(type => probe.addEventListener(type, event => event.stopPropagation(), { signal: ended }));
    probe.addEventListener('transitionend', read, { signal: ended });

    // An element that is not rendered (in a `display: none` subtree) runs no transitions, and none starts when it
    // is shown again: read again when the probe's size goes from 0 to 1 px
    const shown = new ResizeObserver(read);

    ended.addEventListener('abort', () => (shown.disconnect(), probe.remove()), { once: true });
    host.append(probe);
    shown.observe(probe);
    read();

    return CssValueProbe.#distinct(queue, values => names.map(name => values[name]).join('\n'));
  }

  /** An invisible, empty element with a 1 ms transition on the properties */
  static #create(document: Document, names: readonly CssPropertyName[]): HTMLElement {
    const probe = document.createElement('span');

    probe.setAttribute(CssValueProbe.ATTRIBUTE, '');
    probe.setAttribute('aria-hidden', 'true');
    Object.entries({ ...CssValueProbe.#STYLE, 'transition-property': names.join(', ') })
      .forEach(([property, value]) => probe.style.setProperty(property, value, 'important'));

    return probe;
  }

  /** Whether no transition of the probe runs, so its computed values are the final ones */
  static #settled(probe: Element): boolean {
    return probe.getAnimations().length === 0;
  }

  /** The computed values the probe sees */
  static #read<N extends CssPropertyName>(probe: Element, names: readonly N[]): CssValues<N> {
    const style = getComputedStyle(probe);

    return Object.fromEntries(names.map(name => [name, style.getPropertyValue(name).trim()])) as Record<N, string>;
  }

  /** The values whose key differs from the one before; one `transitionend` comes per changed property */
  static async *#distinct<T>(values: AsyncIterable<T>, key: (value: T) => string): AsyncGenerator<T, void, undefined> {
    let previous: string | undefined;

    for await (const value of values) {
      if (key(value) === previous) continue;
      previous = key(value);
      yield value;
    }
  }
}
