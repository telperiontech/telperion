import { type Logical, LogicalAxes } from '@telperion/dom-utils/custom-event/logical-axes';
import { perTarget } from '@telperion/dom-utils/custom-event/per-target';
import { auditFrame } from '@telperion/rx-utils/operators/audit-frame';
import { debounceTime, fromEvent, map, type Observable, share } from 'rxjs';

/** Where a target is scrolled, along its logical axes, and how far it can scroll */
export interface ScrollPosition extends Logical {
  /** The scroll range: how far each axis can scroll from its start */
  readonly range: Logical;
}

/** The shared scroll streams of a target: an element, or a window or document (its scrolling element) */
export class ScrollSource {
  /** Quiet time after which scrolling counts as stopped where the browser has no `scrollend` */
  static readonly STOP_DELAY = 150;

  /** The position once per frame while the target scrolls */
  static readonly positions: (target: EventTarget) => Observable<ScrollPosition> = perTarget(target => fromEvent(target, 'scroll').pipe(
    auditFrame(),
    map(() => ScrollSource.position(target)),
    share(),
  ));

  /** Every scroll event of the target */
  static readonly scrolls: (target: EventTarget) => Observable<Event> = perTarget(target => fromEvent(target, 'scroll').pipe(share()));

  /** The position each time scrolling stops: on `scrollend`, or {@link STOP_DELAY} ms after the last scroll */
  static readonly stops: (target: EventTarget) => Observable<ScrollPosition> = perTarget(target => ScrollSource.#ends(target).pipe(
    map(() => ScrollSource.position(target)),
    share(),
  ));

  /** The position of the target now */
  static position(target: EventTarget): ScrollPosition {
    const scroller = ScrollSource.#scroller(target);
    const range = LogicalAxes.size(scroller, scroller.scrollWidth - scroller.clientWidth, scroller.scrollHeight - scroller.clientHeight);

    return { ...LogicalAxes.of(scroller, scroller.scrollLeft, scroller.scrollTop), range };
  }

  /** The ends of scrolling: the native `scrollend` where the target has it, else a quiet time */
  static #ends(target: EventTarget): Observable<unknown> {
    return 'onscrollend' in target ? fromEvent(target, 'scrollend') : ScrollSource.scrolls(target).pipe(debounceTime(ScrollSource.STOP_DELAY));
  }

  /** The element that scrolls: the target itself, or the scrolling element of a window or document */
  static #scroller(target: EventTarget): Element {
    const owner = 'document' in target ? (target as Window).document : (target as Document);

    return 'scrollTop' in target ? (target as Element) : (owner.scrollingElement as Element);
  }
}
