/**
 * The origin of a referrer (`https://search.example.com`), without its path or query, which may carry a search or
 * an id; `''` for none, an opaque origin or an address that does not parse
 *
 * @param referrer The referrer, e.g. `document.referrer`
 * @returns Its origin, or `''`
 */
export function referrerOrigin(referrer: string): string {
  // `URL.canParse` / `URL.parse` would avoid the try, but are missing from browsers before 2023 and from jsdom
  try {
    return new URL(referrer).origin.replace(/^null$/, '');
  } catch {
    return '';
  }
}
