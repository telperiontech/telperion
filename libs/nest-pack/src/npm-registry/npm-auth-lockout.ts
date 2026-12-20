import { NpmRegistryError } from './npm-registry-error';

/**
 * How many failed sign-ins an IP may make within a window before further attempts answer **429**
 */
export interface NpmAuthLockoutOptions {
  /**
   * Failed attempts allowed per IP within the window
   *
   * @default 20
   */
  attempts?: number;

  /**
   * The window in milliseconds, counted from the first failed attempt
   *
   * @default 15 minutes
   */
  window?: number;
}

/**
 * Counts failed sign-ins per IP, in memory (one replica's view), so tokens can't be guessed at speed.
 *
 * Internal to this entry point: not exported.
 */
export class NpmAuthLockout {
  /** Above this many tracked IPs, expired entries are dropped before a new one is added */
  static readonly #PRUNE_ABOVE = 10_000;

  readonly #failures = new Map<string, { count: number; resetAt: number }>();
  readonly #attempts: number;
  readonly #window: number;

  /**
   * @param options The limit and its window
   * @param now The clock
   */
  constructor(
    options: NpmAuthLockoutOptions,
    private readonly now: () => number = Date.now,
  ) {
    this.#attempts = options.attempts ?? 20;
    this.#window = options.window ?? 15 * 60_000;
  }

  /**
   * @param ip The client's IP
   * @throws {NpmRegistryError} **429** with `Retry-After` while the IP is locked out
   */
  assertOpen(ip: string): void {
    const entry = this.#current(ip);

    if (entry && entry.count >= this.#attempts) {
      throw new NpmRegistryError(429, 'Too many failed authentication attempts', { 'Retry-After': String(Math.ceil((entry.resetAt - this.now()) / 1000)) });
    }
  }

  /**
   * Counts a failed attempt of the IP
   *
   * @param ip The client's IP
   */
  fail(ip: string): void {
    const now = this.now();
    const entry = this.#current(ip) ?? { count: 0, resetAt: now + this.#window };

    if (this.#failures.size > NpmAuthLockout.#PRUNE_ABOVE) {
      [...this.#failures].filter(([, failure]) => failure.resetAt <= now).forEach(([key]) => this.#failures.delete(key));
    }
    this.#failures.set(ip, { count: entry.count + 1, resetAt: entry.resetAt });
  }

  /** The IP's entry while its window runs */
  #current(ip: string): { count: number; resetAt: number } | undefined {
    const entry = this.#failures.get(ip);

    return entry && entry.resetAt > this.now() ? entry : undefined;
  }
}
