import { fromAbortable } from '@telperion/rx-utils/from-abortable';
import { defer, distinctUntilChanged, finalize, map, type Observable, startWith } from 'rxjs';

import { cssValues } from '@telperion/dom-utils/style/css-values';

/** The scheme an element's colours are in */
export type ColorScheme = 'light' | 'dark';

/** Changes with the scheme, for {@link cssValues} to hear */
const PROPERTY = '--telperion-used-color-scheme';

/**
 * The colour scheme an element is shown in, now and on every change: what `light-dark()` picks there. So it follows
 * whatever decides it on the page, a choice in the app's settings (`color-scheme` on some element around it) or the
 * system's, and not only the system's as `matchMedia('(prefers-color-scheme: dark)')` does.
 *
 * For what CSS cannot colour, such as a map, a chart on a canvas or a widget with a theme of its own; everything else
 * needs only `light-dark()`.
 *
 * ```ts
 * import { colorScheme } from '@telperion/dom-utils/style/color-scheme';
 *
 * colorScheme(container).subscribe(scheme => map.setStyle(styles[scheme]));
 * ```
 *
 * - The first value comes at once, on subscribe.
 * - A page that sets no `color-scheme` is light, whatever the system's is, as its colours are.
 * - It puts an invisible, empty element into `element` while it is subscribed, see {@link cssValues}.
 * - In a browser without `light-dark()` it says `light`.
 *
 * @param element Where to look; it must be able to hold a rendered child
 */
export function colorScheme(element: Element | ShadowRoot): Observable<ColorScheme> {
  return defer(() => {
    const probe = createProbe(element.ownerDocument);

    element.append(probe);

    return fromAbortable(signal => cssValues(probe, [PROPERTY], { signal })).pipe(
      startWith(null),
      map((): ColorScheme => (getComputedStyle(probe).color === 'rgb(0, 0, 0)' ? 'dark' : 'light')),
      distinctUntilChanged(),
      finalize(() => probe.remove()),
    );
  });
}

function createProbe(document: Document): HTMLElement {
  const probe = document.createElement('span');
  const style = {
    position: 'absolute',
    visibility: 'hidden',
    'pointer-events': 'none',
    transition: 'none',
    // Without `light-dark()` the second declaration is dropped, and the first one stays
    color: 'white',
    [PROPERTY]: 'light-dark(white, black)',
  };

  probe.setAttribute('aria-hidden', 'true');
  Object.entries(style).forEach(([property, value]) => probe.style.setProperty(property, value, 'important'));
  probe.style.setProperty('color', 'light-dark(white, black)', 'important');

  return probe;
}
