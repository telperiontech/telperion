import { filter, fromEvent, map, type Observable } from 'rxjs';

/** A click on a link to a page of this origin, which nobody has handled yet */
export interface LinkClick {
  /** The click. The browser follows the link unless you call its `preventDefault()` */
  readonly event: MouseEvent;
  /** Where the link goes */
  readonly url: URL;
}

/**
 * The clicks on plain links (`<a href>`) inside an element that would load another page of this origin, so that an
 * app can go there without loading itself again. For content that is not a template of the app: a micro frontend,
 * HTML from a server or an editor.
 *
 * ```ts
 * import { linkClicks } from '@telperion/dom-utils/event/link-clicks';
 *
 * linkClicks(article).subscribe(({ event, url }) => {
 *   event.preventDefault();
 *   router.navigate(url.pathname + url.search + url.hash);
 * });
 * ```
 *
 * It leaves out what only the browser can do, and what somebody else does already:
 *
 * - links to another origin, with a `target` (`_self` asks for a full page load) or with `download`;
 * - clicks that open a tab or a window: with another button than the first, or with Ctrl, Shift, Alt or Meta;
 * - clicks whose `preventDefault()` was called, e.g. by the link component of a router.
 *
 * Links in open shadow roots inside the element count too. Whether an address is a page of the app or a file is not
 * known here: ask before `preventDefault()`.
 *
 * @param root The element whose links are watched
 * @returns An Observable of the clicks, which listens while it is subscribed
 */
export function linkClicks(root: HTMLElement | ShadowRoot): Observable<LinkClick> {
  return fromEvent<MouseEvent>(root, 'click').pipe(
    filter(event => !event.defaultPrevented && event.button === 0 && !(event.ctrlKey || event.shiftKey || event.altKey || event.metaKey)),
    map(event => ({ event, link: linkIn(event, root) })),
    filter((click): click is { event: MouseEvent; link: HTMLAnchorElement } => !!click.link && staysHere(click.link)),
    map(({ event, link }) => ({ event, url: new URL(link.href) })),
  );
}

/** The link that was clicked. The path of the event reaches into shadow roots; what is around `root` is not looked at */
function linkIn(event: MouseEvent, root: EventTarget): HTMLAnchorElement | undefined {
  const path = event.composedPath();

  return path.slice(0, path.indexOf(root)).find(node => node instanceof HTMLAnchorElement && node.hasAttribute('href')) as HTMLAnchorElement | undefined;
}

function staysHere(link: HTMLAnchorElement): boolean {
  return link.origin === link.ownerDocument.location.origin && link.target === '' && !link.hasAttribute('download');
}
