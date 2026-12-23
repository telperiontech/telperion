/*
 * Registry of the SVG icon sets `<tp-icon family="…">` can render.
 *
 * An icon set is a name and a `resolve(slug, variant)` function that returns
 * the icon's SVG markup, synchronously or as a promise. Where the markup comes
 * from is the set's business: a CDN, the app's own files, or a string bundled
 * into the app (no request at all). Each `(set, slug, variant)` is resolved
 * once; the sanitised result lives in the shared sprite.
 *
 * The library registers `simple-icons` and `thesvg` itself; `material` is the
 * font-based family. These names are reserved.
 */

import { IconSprite } from "./icon-sprite";
import { SvgSymbol } from "./svg-symbol";

/** How an icon set turns a slug (and variant) into SVG markup. */
export interface IconSetDefinition {
  /**
   * Return the SVG document of one icon. Called once per `(slug, variant)`;
   * a rejection (or throw) is reported as `tp-icon-error` and retried on the
   * next request.
   */
  resolve(slug: string, variant: string | undefined): string | Promise<string>;
  /** Variant used when `<tp-icon>` has no `variant` attribute. */
  defaultVariant?: string;
}

/** What a loaded icon reports (also the `tp-icon-load` event detail). */
export interface IconMeta {
  family: string;
  slug: string;
  variant?: string;
  /** The source SVG's `viewBox`, kept on the symbol; the `<svg>` inside `<tp-icon>` gets its size from the origin. */
  viewBox: string;
  /** The SVG's `<title>`, used as `aria-label` when the element has none. */
  title?: string;
}

/**
 * The icon sets `<tp-icon family="…" slug="…">` can show. `IconSets.register(name, { resolve })` adds your
 * own, from a function that returns the SVG markup of a slug; each icon is loaded once per page.
 */
export class IconSets {
  /** Names users cannot register: the font family and the built-in sets. */
  static readonly RESERVED = ["material", "simple-icons", "thesvg"] as const;

  /** Set names, slugs and variants: word characters, dots and single hyphens. */
  static readonly #NAME = /^[a-z0-9_.]+(?:-[a-z0-9_.]+)*$/i;

  static readonly #sets = new Map<string, IconSetDefinition>();
  static readonly #waiting = new Map<string, PromiseWithResolvers<void>>();
  static readonly #loads = new Map<string, Promise<IconMeta>>();
  /** Symbol ids per set, so a set can be cleared without touching the others. */
  static readonly #symbols = new Map<string, Map<string, IconMeta>>();

  /**
   * Register an icon set. Throws for an invalid or reserved name, or a name
   * that is already registered (like `customElements.define`).
   *
   * @example
   * ```ts
   * IconSets.register("brand", { resolve: slug => fetch(`/icons/${slug}.svg`).then(r => r.text()) });
   * ```
   */
  static register(name: string, definition: IconSetDefinition): void {
    if ((IconSets.RESERVED as readonly string[]).includes(name)) {
      throw new Error(`[tp-icon] "${name}" is a reserved icon family`);
    }
    IconSets.define(name, definition);
  }

  /** Whether `name` is registered. */
  static has(name: string): boolean {
    return IconSets.#sets.has(name);
  }

  /** Resolves once `name` is registered (immediately if it already is). */
  static whenDefined(name: string): Promise<void> {
    if (IconSets.#sets.has(name)) return Promise.resolve();

    return IconSets.#waiter(name).promise;
  }

  /**
   * The sprite id of an icon: `tp-icon-${set}--${slug}[--${variant}]`. `--`
   * cannot occur inside a name, so ids never collide.
   */
  static symbolId(set: string, slug: string, variant?: string): string {
    return ["tp-icon-" + set, slug, variant].filter(Boolean).join("--");
  }

  /**
   * Put an icon into the sprite. Waits for the set to be registered, dedupes
   * concurrent requests and caches the result; a failure is not cached.
   */
  static load(set: string, slug: string, variant?: string): Promise<IconMeta> {
    const id = IconSets.symbolId(set, slug, variant);
    const cached = IconSets.#loads.get(id);

    if (cached) return cached;

    const load = IconSets.#load(set, slug, variant, id);
    IconSets.#loads.set(id, load);
    load.catch(() => {
      if (IconSets.#loads.get(id) === load) IconSets.#loads.delete(id);
    });

    return load;
  }

  /** The icons of `set` currently in the sprite. */
  static loaded(set: string): IconMeta[] {
    return Array.from(IconSets.#symbols.get(set)?.values() ?? []);
  }

  /** Drop the cached icons of `set` (every set when omitted) and their symbols. Meant for tests. */
  static clear(set?: string): void {
    const sets = set === undefined ? Array.from(IconSets.#symbols.keys()) : [set];

    for (const name of sets) {
      const ids = Array.from(IconSets.#symbols.get(name)?.keys() ?? []);
      IconSprite.remove(ids);
      IconSets.#symbols.delete(name);
    }

    for (const id of Array.from(IconSets.#loads.keys())) {
      if (set === undefined || id.startsWith(`tp-icon-${set}--`)) IconSets.#loads.delete(id);
    }
  }

  /**
   * Register without the reserved-name check. For the library's own sets
   * (`simple-icons`, `thesvg`); use {@link IconSets.register}.
   * @internal
   */
  static define(name: string, definition: IconSetDefinition): void {
    if (name === "material" || !IconSets.#NAME.test(name)) {
      throw new Error(`[tp-icon] Invalid icon set name: ${JSON.stringify(name)}`);
    }

    if (IconSets.#sets.has(name)) {
      throw new Error(`[tp-icon] Icon set "${name}" is already registered`);
    }
    IconSets.#sets.set(name, definition);
    IconSets.#waiting.get(name)?.resolve();
    IconSets.#waiting.delete(name);
  }

  /** Default variant of a registered set. */
  static defaultVariant(name: string): string | undefined {
    return IconSets.#sets.get(name)?.defaultVariant;
  }

  static async #load(set: string, slug: string, variant: string | undefined, id: string): Promise<IconMeta> {
    for (const [label, value] of [["slug", slug], ["variant", variant]] as const) {
      if (value !== undefined && !IconSets.#NAME.test(value)) {
        throw new Error(`[tp-icon] Invalid ${label} for "${set}": ${JSON.stringify(value)}`);
      }
    }

    if (!IconSets.has(set)) await IconSets.whenDefined(set);

    const markup = await IconSets.#sets.get(set)!.resolve(slug, variant);
    const { symbol, viewBox, title } = SvgSymbol.parse(markup, id);
    IconSprite.add(symbol);

    const meta: IconMeta = { family: set, slug, variant, viewBox, title };

    if (!IconSets.#symbols.has(set)) IconSets.#symbols.set(set, new Map());
    IconSets.#symbols.get(set)!.set(id, meta);

    return meta;
  }

  static #waiter(name: string): PromiseWithResolvers<void> {
    if (!IconSets.#waiting.has(name)) IconSets.#waiting.set(name, Promise.withResolvers<void>());

    return IconSets.#waiting.get(name)!;
  }
}
