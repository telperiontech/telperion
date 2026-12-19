import { defineEvent } from '@telperion/dom-utils/custom-event/define-event';
import { type LogicalAxis, LogicalAxes, type LogicalEdge } from '@telperion/dom-utils/custom-event/logical-axes';
import { type ScrollPosition, ScrollSource } from '@telperion/dom-utils/custom-event/scroll-source';
import { defer, distinctUntilChanged, filter, map, merge, type Observable, pairwise, skip, startWith } from 'rxjs';

export type { ScrollPosition } from '@telperion/dom-utils/custom-event/scroll-source';

/** The `detail` of `tpscrollturn`: scrolling along `axis` turned from one end to the other */
export interface ScrollTurn {
  readonly axis: LogicalAxis;
  /** The end it was scrolling toward */
  readonly from: LogicalEdge;
  /** The end it scrolls toward now */
  readonly to: LogicalEdge;
  readonly position: ScrollPosition;
}

/** The `detail` of `tpscrolledge`: scrolling reached an end of `axis` */
export interface ScrollEdge {
  readonly axis: LogicalAxis;
  readonly edge: LogicalEdge;
  readonly position: ScrollPosition;
}

/** The scroll events and their `detail`, on elements, documents and windows */
export interface TpScrollEventMap {
  /** Scrolling toward the block start (up in horizontal text), once per frame */
  tpscrollblockstart: CustomEvent<ScrollPosition>;
  /** Scrolling toward the block end (down in horizontal text), once per frame */
  tpscrollblockend: CustomEvent<ScrollPosition>;
  /** Scrolling toward the inline start (left in `ltr` horizontal text), once per frame */
  tpscrollinlinestart: CustomEvent<ScrollPosition>;
  /** Scrolling toward the inline end (right in `ltr` horizontal text), once per frame */
  tpscrollinlineend: CustomEvent<ScrollPosition>;
  /** Scrolling along an axis turned toward its other end */
  tpscrollturn: CustomEvent<ScrollTurn>;
  /** Scrolling began */
  tpscrollbegin: CustomEvent<ScrollPosition>;
  /** Scrolling stopped: on `scrollend`, or a quiet time where the browser has none */
  tpscrollstop: CustomEvent<ScrollPosition>;
  /** Scrolling reached the start or the end of an axis */
  tpscrolledge: CustomEvent<ScrollEdge>;
}

declare global {
   
  interface ElementEventMap extends TpScrollEventMap {}
  interface DocumentEventMap extends TpScrollEventMap {}
  interface WindowEventMap extends TpScrollEventMap {}
   
}

/** The scroll events, derived from the shared {@link ScrollSource} streams of a target */
class ScrollEvents {
  /** How close to an end counts as at it, for fractional scroll positions */
  static readonly EDGE_TOLERANCE = 1;

  /** Whether a position is at each end of an axis */
  static readonly #AT: Readonly<Record<LogicalEdge, (position: ScrollPosition, axis: LogicalAxis) => boolean>> = {
    start: (position, axis) => position[axis] <= ScrollEvents.EDGE_TOLERANCE,
    end: (position, axis) => position[axis] >= position.range[axis] - ScrollEvents.EDGE_TOLERANCE,
  };

  /** Each frame's position with its movement since the last one, from the position when listening started */
  static moves(target: EventTarget): Observable<{ readonly position: ScrollPosition; readonly sign: Readonly<Record<LogicalAxis, number>> }> {
    return defer(() => ScrollSource.positions(target).pipe(startWith(ScrollSource.position(target)))).pipe(
      pairwise(),
      map(([previous, position]) => ({
        position,
        sign: { block: Math.sign(position.block - previous.block), inline: Math.sign(position.inline - previous.inline) },
      })),
    );
  }

  /** The turns of each axis: a movement toward the other end than the last one */
  static turns(target: EventTarget): Observable<ScrollTurn> {
    return merge(...LogicalAxes.AXES.map(axis => ScrollEvents.moves(target).pipe(
      filter(({ sign }) => sign[axis] !== 0),
      distinctUntilChanged((a, b) => a.sign[axis] === b.sign[axis]),
      pairwise(),
      map(([from, to]) => ({ axis, from: LogicalAxes.edgeOf(from.sign[axis]), to: LogicalAxes.edgeOf(to.sign[axis]), position: to.position })),
    )));
  }

  /** Reaching an end of each axis, from not being at it */
  static edges(target: EventTarget): Observable<ScrollEdge> {
    return merge(...LogicalAxes.AXES.map(axis => defer(() => ScrollSource.positions(target).pipe(startWith(ScrollSource.position(target)))).pipe(
      map(position => ({ axis, edge: LogicalAxes.EDGES.find(edge => ScrollEvents.#AT[edge](position, axis)), position })),
      distinctUntilChanged((a, b) => a.edge === b.edge),
      skip(1),
      filter((reached): reached is ScrollEdge => reached.edge !== undefined),
    )));
  }

  /** The first scroll after a stop, and the first one after listening started */
  static begins(target: EventTarget): Observable<ScrollPosition> {
    return merge(ScrollSource.scrolls(target).pipe(map(() => true)), ScrollSource.stops(target).pipe(map(() => false))).pipe(
      startWith(false),
      pairwise(),
      filter(([was, is]) => is && !was),
      map(() => ScrollSource.position(target)),
    );
  }
}

LogicalAxes.AXES.forEach(axis => LogicalAxes.EDGES.forEach(edge => defineEvent<ScrollPosition>(
  `tpscroll${axis}${edge}`,
  target => ScrollEvents.moves(target).pipe(filter(({ sign }) => sign[axis] === LogicalAxes.SIGNS[edge]), map(({ position }) => position)),
)));
defineEvent('tpscrollturn', ScrollEvents.turns);
defineEvent('tpscrollbegin', ScrollEvents.begins);
defineEvent('tpscrollstop', ScrollSource.stops);
defineEvent('tpscrolledge', ScrollEvents.edges);
