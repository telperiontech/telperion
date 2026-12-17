/**
 * What analytics needs from the page it runs in. {@link browserPage} is the browser's; tests pass an in-memory one
 * (`MemoryAnalyticsPage` of `@telperion/analytics/testing`).
 */
export interface AnalyticsPage {
  /** The app's origin, for the page addresses sent (`https://app.example.com`) */
  readonly origin: string;
  /** Where the person came from: the referrer's origin only, `''` for none */
  readonly referrer: string;
  /** The page's global object, where a provider's tag keeps its state (e.g. GA4's `dataLayer`) */
  readonly globals: Record<string, unknown>;
  /** Loads a provider's script once; rejects when it is blocked */
  loadScript(src: string): Promise<unknown>;
  /** Expires the cookies whose names match, on the host and every parent domain */
  expireCookies(match: RegExp): void;
}
