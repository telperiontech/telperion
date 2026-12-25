/**
 * There are no Web Locks here: Node before 24.5, a page that is not a secure context (`https:` or `localhost`), or an
 * old browser. Nothing is known about other tabs then; decide whether to go on as if this context were the only one.
 */
export class WebLocksUnavailableError extends Error {
  override readonly name = 'WebLocksUnavailableError';

  constructor() {
    super('Web Locks are not available here');
  }
}
