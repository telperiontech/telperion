import type { MfeRemoteModule } from './contract';

/** Options of {@link importMfe} */
export interface ImportMfeOptions {
  /** The signal `mountMfe` gives to `load`: tells whether the remote failed later, while it started */
  readonly signal?: AbortSignal;
}

/**
 * Loads a remote's ES module with `import()`, for the `load` of `mountMfe`:
 *
 * ```ts
 * load: signal => importMfe('https://calendar.example.com/remote.js', { signal })
 * ```
 *
 * Trying again works. A browser may keep the outcome of an `import()` until the page reloads, so after a failure the
 * next call asks for another address of the same file (`remote.js?retry=1`), also after the person left the remote and
 * came back. That renews this file only: when one of the files it imports is what failed, the page may have to be
 * loaded again.
 *
 * @template C The shell's services, see `MfeProps`
 * @param url The address of the module. Its server has to answer with CORS headers when it is another origin
 */
export function importMfe<C = unknown>(url: string | URL, { signal }: ImportMfeOptions = {}): Promise<MfeRemoteModule<C>> {
  return MfeImports.load(new URL(url, globalThis.document?.baseURI), signal) as Promise<MfeRemoteModule<C>>;
}

/** The imports of this page. It has one, like the browser's own memory of modules */
class MfeImports {
  /** How often each address failed */
  static readonly #failures = new Map<string, number>();

  static load({ href }: URL, signal?: AbortSignal): Promise<unknown> {
    const failures = MfeImports.#failures.get(href) ?? 0;
    // The same number however often it is told
    const failed = () => void MfeImports.#failures.set(href, failures + 1);

    signal?.addEventListener('abort', () => MfeImports.#isFailure(signal.reason) && failed(), { once: true });

    return import(/* @vite-ignore */ /* webpackIgnore: true */ MfeImports.#address(href, failures)).catch((error: unknown) => {
      failed();

      throw error;
    });
  }

  /** Whether a mount ended with an error, and not because the person left */
  static #isFailure(reason: unknown): boolean {
    return reason instanceof Error && reason.cause !== undefined;
  }

  static #address(href: string, failures: number): string {
    const address = new URL(href);

    Object.entries(failures ? { retry: String(failures) } : {}).forEach(([name, value]) => address.searchParams.set(name, value));

    return address.href;
  }
}
