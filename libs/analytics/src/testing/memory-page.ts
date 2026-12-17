import type { AnalyticsPage } from '@telperion/analytics/core/page';

/**
 * Options of {@link MemoryAnalyticsPage}
 */
export interface MemoryAnalyticsPageOptions {
  /** `https://app.example.com` by default */
  readonly origin?: string;
  /** `''` by default */
  readonly referrer?: string;
  /** Whether scripts fail to load, as with a content blocker; `false` by default */
  readonly blocked?: boolean;
}

/**
 * An {@link AnalyticsPage} in memory, for tests: its globals are a plain object, and it records the scripts loaded
 * and the cookie patterns expired instead of touching a document
 */
export class MemoryAnalyticsPage implements AnalyticsPage {
  readonly origin: string;
  readonly referrer: string;
  readonly globals: Record<string, unknown> = {};
  /** The addresses of every `loadScript` call, in order */
  readonly scripts: string[] = [];
  /** The patterns of every `expireCookies` call, in order */
  readonly expired: RegExp[] = [];

  readonly #blocked: boolean;

  constructor({ origin = 'https://app.example.com', referrer = '', blocked = false }: MemoryAnalyticsPageOptions = {}) {
    this.origin = origin;
    this.referrer = referrer;
    this.#blocked = blocked;
  }

  loadScript(src: string): Promise<unknown> {
    this.scripts.push(src);

    return this.#blocked ? Promise.reject(new Error(`${src} is blocked`)) : Promise.resolve();
  }

  expireCookies(match: RegExp): void {
    this.expired.push(match);
  }
}

/**
 * An in-memory page for tests (see {@link MemoryAnalyticsPage})
 *
 * @param options The origin, the referrer and whether scripts are blocked
 * @returns The page
 */
export function memoryPage(options?: MemoryAnalyticsPageOptions): MemoryAnalyticsPage {
  return new MemoryAnalyticsPage(options);
}
