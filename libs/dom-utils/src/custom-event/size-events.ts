import { defineEvent } from '@telperion/dom-utils/custom-event/define-event';
import { type Logical, LogicalAxes } from '@telperion/dom-utils/custom-event/logical-axes';
import { perTarget } from '@telperion/dom-utils/custom-event/per-target';
import { filter, map, Observable, pairwise, shareReplay } from 'rxjs';

/** The `detail` of the size events: the element's border-box size along its logical axes, and the one before */
export interface SizeChange extends Logical {
  readonly previous: Logical;
}

/** A change of size along an axis */
export type SizeChangeKind = 'grow' | 'shrink';

/** The size events and their `detail`, on elements */
export interface TpSizeEventMap {
  /** The element's inline size (its width in horizontal text) grew */
  tpinlinegrow: CustomEvent<SizeChange>;
  /** The element's inline size shrank */
  tpinlineshrink: CustomEvent<SizeChange>;
  /** The element's block size (its height in horizontal text) grew */
  tpblockgrow: CustomEvent<SizeChange>;
  /** The element's block size shrank */
  tpblockshrink: CustomEvent<SizeChange>;
}

declare global {
   
  interface ElementEventMap extends TpSizeEventMap {}
}

/** The size of an element, observed while any of its size events is listened */
class SizeEvents {
  /** The sign of each change */
  static readonly SIGNS: Readonly<Record<SizeChangeKind, number>> = Object.freeze({ grow: 1, shrink: -1 });

  /**
   * The border-box size of an element, from a `ResizeObserver` of its own (the size is already logical there).
   * A listener that comes later starts from the last size.
   */
  static readonly sizes: (target: EventTarget) => Observable<Logical> = perTarget(target => new Observable<Logical>(subscriber => {
    const observer = new ResizeObserver(entries => entries
      .flatMap(entry => [...entry.borderBoxSize])
      .forEach(box => subscriber.next({ block: box.blockSize, inline: box.inlineSize })));

    observer.observe(target as Element, { box: 'border-box' });

    return () => observer.disconnect();
  }).pipe(shareReplay({ bufferSize: 1, refCount: true })));
}

LogicalAxes.AXES.forEach(axis => (['grow', 'shrink'] as const).forEach(kind => defineEvent<SizeChange>(
  `tp${axis}${kind}`,
  target => SizeEvents.sizes(target).pipe(
    pairwise(),
    filter(([previous, size]) => Math.sign(size[axis] - previous[axis]) === SizeEvents.SIGNS[kind]),
    map(([previous, size]) => ({ ...size, previous })),
  ),
)));
