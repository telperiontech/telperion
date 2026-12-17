/**
 * A page view as providers receive it: the route pattern as path, address and title, so no id, query or fragment
 * of the URL, and no document title (which could name a person's file), ever leaves the app
 */
export interface PageView {
  /** The route pattern (`/drops/:id`) */
  readonly path: string;
  /** The app's origin and the pattern (`https://app.example.com/drops/:id`) */
  readonly location: string;
  /** The pattern again */
  readonly title: string;
}

/**
 * The page view of a route pattern
 *
 * @param origin The app's origin (`https://app.example.com`)
 * @param path The route pattern (`/drops/:id`)
 * @returns The scrubbed page view
 */
export function pageView(origin: string, path: string): PageView {
  return { path, location: `${origin}${path}`, title: path };
}
