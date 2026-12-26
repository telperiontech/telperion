/**
 * How many failed sign-ins an IP may make within a window before further attempts answer **429**
 */
export interface AuthLockoutOptions {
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
 * Internal to this package: not exported.
 */
export class AuthLockout {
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
    options: AuthLockoutOptions,
    private readonly now: () => number = Date.now,
  ) {
    this.#attempts = options.attempts ?? 20;
    this.#window = options.window ?? 15 * 60_000;
  }

  /**
   * @param ip The client's IP
   * @returns The seconds until the IP may try again, or `undefined` when it is not locked out
   */
  retryAfter(ip: string): number | undefined {
    const entry = this.#current(ip);

    return entry && entry.count >= this.#attempts ? Math.ceil((entry.resetAt - this.now()) / 1000) : undefined;
  }

  /**
   * Counts a failed attempt of the IP
   *
   * @param ip The client's IP
   */
  fail(ip: string): void {
    const now = this.now();
    const entry = this.#current(ip) ?? { count: 0, resetAt: now + this.#window };

    if (this.#failures.size > AuthLockout.#PRUNE_ABOVE) {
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
