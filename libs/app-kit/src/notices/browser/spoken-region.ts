import { ignoreElements, mergeMap, type Observable, timer, using } from 'rxjs';

import type { SpokenNotice } from '../notices.types';

/**
 * Two live regions nobody sees, next to an element: what is put into them, a screen reader reads. The visible list is
 * no such region, because its buttons and everything that is drawn again would be read along.
 */
export class SpokenRegion {
  /** How long a text stays, for the screen reader to take it. The same text can be read again after it. */
  static readonly #STAYS = 1000;
  static readonly #HIDDEN = 'position:absolute;inline-size:1px;block-size:1px;margin:-1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap';

  /** Reads the texts while it is subscribed to. They are next to the element, so that a dialog around it holds them too. */
  static read(spoken$: Observable<SpokenNotice>, element: Element): Observable<never> {
    return using(
      () => new SpokenRegion(element),
      region => spoken$.pipe(mergeMap(spoken => (region as SpokenRegion).#read(spoken)), ignoreElements()),
    );
  }

  readonly #regions: Readonly<Record<'polite' | 'assertive', HTMLElement>>;

  private constructor(element: Element) {
    const region = (live: string) => {
      const made = element.ownerDocument.createElement('div');

      made.setAttribute('aria-live', live);
      made.setAttribute('style', SpokenRegion.#HIDDEN);

      return made;
    };

    this.#regions = { polite: region('polite'), assertive: region('assertive') };
    element.after(...Object.values(this.#regions));
  }

  unsubscribe(): void {
    Object.values(this.#regions).forEach(region => region.remove());
  }

  #read({ text, urgent }: SpokenNotice): Observable<unknown> {
    return using(
      () => {
        const line = this.#regions.polite.ownerDocument.createElement('p');

        line.textContent = text;
        this.#regions[urgent ? 'assertive' : 'polite'].append(line);

        return { unsubscribe: () => line.remove() };
      },
      () => timer(SpokenRegion.#STAYS),
    );
  }
}
