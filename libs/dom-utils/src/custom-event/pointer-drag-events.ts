import { defineEvent } from '@telperion/dom-utils/custom-event/define-event';
import { type Logical, LogicalAxes } from '@telperion/dom-utils/custom-event/logical-axes';
import { perTarget } from '@telperion/dom-utils/custom-event/per-target';
import { auditFrame } from '@telperion/rx-utils/operators/audit-frame';
import { concat, filter, fromEvent, map, merge, type Observable, of, ReplaySubject, share, switchMap, take, takeUntil } from 'rxjs';

/** A phase of a pointer drag */
export type PointerDragPhase = 'start' | 'move' | 'end' | 'cancel';

/**
 * The `detail` of the pointer drag events: the pointer event and how far the pointer is from where it went
 * down, physically (`x` right, `y` down) and along the element's logical axes (`block`, `inline`)
 */
export interface PointerDrag extends Logical {
  readonly phase: PointerDragPhase;
  readonly event: PointerEvent;
  readonly x: number;
  readonly y: number;
}

/** The pointer drag events and their `detail`, on elements */
export interface TpPointerDragEventMap {
  /** A pointer pressed on the element moved past the drag threshold */
  tppointerdragstart: CustomEvent<PointerDrag>;
  /** The dragging pointer moved, once per frame */
  tppointerdragmove: CustomEvent<PointerDrag>;
  /** The dragging pointer was released */
  tppointerdragend: CustomEvent<PointerDrag>;
  /** The browser cancelled the dragging pointer (`pointercancel`), e.g. it began to scroll */
  tppointerdragcancel: CustomEvent<PointerDrag>;
}

declare global {
   
  interface ElementEventMap extends TpPointerDragEventMap {}
}

/** The pointer drags of an element: the primary pointer, pressed with the main button, moved past a threshold */
class PointerDragEvents {
  /** How far (in CSS pixels) a pressed pointer moves before it drags, so a click is not a drag */
  static readonly THRESHOLD = 4;

  /** The phases, each its own event */
  static readonly PHASES: readonly PointerDragPhase[] = Object.freeze(['start', 'move', 'end', 'cancel'] as const);

  /** Every drag of an element, phase by phase, shared by its drag events */
  static readonly drags: (target: EventTarget) => Observable<PointerDrag> = perTarget(target => fromEvent<PointerEvent>(target, 'pointerdown').pipe(
    filter(down => down.isPrimary && down.button === 0),
    switchMap(down => PointerDragEvents.#drag(target as Element, down)),
    share(),
  ));

  /**
   * One drag: nothing until the pointer passes the threshold, then start, moves once per frame, and end or
   * cancel. The pointer is followed on its window, so it can leave the element; no pointer capture is taken.
   */
  static #drag(target: Element, down: PointerEvent): Observable<PointerDrag> {
    const root: EventTarget = down.view ?? target.ownerDocument;
    const pointer = (type: string) => fromEvent<PointerEvent>(root, type).pipe(filter(event => event.pointerId === down.pointerId));
    const ends = merge(
      pointer('pointerup').pipe(map(event => ['end', event] as const)),
      pointer('pointercancel').pipe(map(event => ['cancel', event] as const)),
    // Kept once it came: the moves stop on it, and the end frame reads it later (after the last move's frame)
    ).pipe(take(1), share({ connector: () => new ReplaySubject(1), resetOnComplete: false, resetOnRefCountZero: false }));
    const moves = pointer('pointermove').pipe(takeUntil(ends));
    const frame = (phase: PointerDragPhase, event: PointerEvent): PointerDrag => {
      const [x, y] = [event.clientX - down.clientX, event.clientY - down.clientY];

      return { phase, event, x, y, ...LogicalAxes.of(target, x, y) };
    };

    return moves.pipe(
      filter(move => Math.hypot(move.clientX - down.clientX, move.clientY - down.clientY) >= PointerDragEvents.THRESHOLD),
      take(1),
      switchMap(start => concat(
        of(frame('start', start)),
        moves.pipe(auditFrame(), map(move => frame('move', move))),
        ends.pipe(map(([phase, event]) => frame(phase, event))),
      )),
    );
  }
}

PointerDragEvents.PHASES.forEach(phase => defineEvent<PointerDrag>(
  `tppointerdrag${phase}`,
  target => PointerDragEvents.drags(target).pipe(filter(drag => drag.phase === phase)),
));
