/**
 * Options of {@link loadScript}
 */
export interface LoadScriptOptions {
  /** The document to add the script to; the global `document` by default */
  document?: Document;
  /**
   * Attributes of the `<script>`, e.g. `{ nonce, crossorigin: 'anonymous' }`. Only the first call for a `src`
   * creates the element, so only its attributes count.
   */
  attributes?: Readonly<Record<string, string>>;
}

/**
 * A script that did not load: the network failed, the server answered with an error, or a Content-Security-Policy
 * or a content blocker refused it.
 */
export class ScriptLoadError extends Error {
  override readonly name = 'ScriptLoadError';

  constructor(
    /** The script's address */
    readonly src: string,
  ) {
    super(`The script ${src} did not load`);
  }
}

/** The pending or settled load of every script, by document and address */
const loads = new WeakMap<Document, Map<string, Promise<HTMLScriptElement>>>();

/**
 * Loads a classic script by adding an async `<script src>` to the document's `<head>`, once per address and
 * document: later calls for the same `src` return the first call's promise, so it loads and runs only once.
 *
 * Use it for third-party scripts that must load only on demand, e.g. an analytics tag after consent, instead of a
 * `<script>` in `index.html` or an inline snippet (which would need `'unsafe-inline'` in the Content-Security-Policy).
 *
 * ```ts
 * import { loadScript } from '@telperion/dom-utils/script/load-script';
 *
 * await loadScript('https://cdn.example.com/widget.js', { attributes: { crossorigin: 'anonymous' } });
 * ```
 *
 * A failed load stays failed for that address: the promise rejects with a {@link ScriptLoadError}, and the element
 * stays in the document.
 *
 * @param src The script's address
 * @param options The document and the element's attributes
 * @returns Resolves with the `<script>` element once the script has run, rejects with a {@link ScriptLoadError}
 */
export function loadScript(src: string, { document = globalThis.document, attributes = {} }: LoadScriptOptions = {}): Promise<HTMLScriptElement> {
  const scripts = loads.get(document) ?? new Map<string, Promise<HTMLScriptElement>>();
  const load = scripts.get(src) ?? append(document, src, attributes);

  loads.set(document, scripts.set(src, load));

  return load;
}

/** Adds the `<script>` and settles with its `load` or `error` event */
function append(document: Document, src: string, attributes: Readonly<Record<string, string>>): Promise<HTMLScriptElement> {
  const script = Object.assign(document.createElement('script'), { async: true });

  Object.entries(attributes).forEach(([name, value]) => script.setAttribute(name, value));

  return new Promise<HTMLScriptElement>((resolve, reject) => {
    script.addEventListener('load', () => resolve(script), { once: true });
    script.addEventListener('error', () => reject(new ScriptLoadError(src)), { once: true });
    script.src = src;
    document.head.append(script);
  });
}
