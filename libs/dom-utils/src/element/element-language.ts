import { defer, distinctUntilChanged, map, Observable, startWith } from 'rxjs';

/**
 * The language of an element, now and on every change: the `lang` of the closest element that has one, itself
 * included, also around the shadow root it is in. It is a BCP 47 tag such as `en` or `pt-BR`, and `''` when the page
 * names none.
 *
 * For code that has to know the language of its surroundings, such as a widget or a micro frontend; styles have
 * `:lang()`.
 *
 * ```ts
 * import { elementLanguage } from '@telperion/dom-utils/element/element-language';
 *
 * elementLanguage(widget).subscribe(language => widget.render(texts[language]));
 * ```
 *
 * The first value comes at once, on subscribe. An element that is moved to another place says so with the next change
 * of a `lang`, not before.
 *
 * @param element The element to look at
 */
export function elementLanguage(element: Element): Observable<string> {
  return defer(() => langChanges([...rootsOf(element)]).pipe(
    startWith(null),
    map(() => languageOf(element)),
    distinctUntilChanged(),
  ));
}

function langChanges(roots: readonly Node[]): Observable<unknown> {
  return new Observable(subscriber => {
    const observer = new MutationObserver(records => subscriber.next(records));

    roots.forEach(root => observer.observe(root, { subtree: true, attributes: true, attributeFilter: ['lang'] }));

    return () => observer.disconnect();
  });
}

/** The root of the element, and those around it when it is in a shadow root */
function* rootsOf(element: Element): Generator<Node> {
  const root = element.getRootNode();

  yield root;

  if (root instanceof ShadowRoot) {
    yield* rootsOf(root.host);
  }
}

function languageOf(element: Element): string {
  const closest = element.closest('[lang]');
  const root = element.getRootNode();

  return closest?.getAttribute('lang') ?? (root instanceof ShadowRoot ? languageOf(root.host) : '');
}
