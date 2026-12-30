import { defineEvent } from '@telperion/dom-utils/event/define-event';
import { perTarget } from '@telperion/dom-utils/event/per-target';
import { defer, EMPTY, filter, fromEvent, map, merge, type Observable, share, startWith, switchMap, take, takeUntil, timer, withLatestFrom } from 'rxjs';

/** What asked for the context menu: a mouse or trackpad, a finger, or the keyboard */
export type ContextMenuSource = 'pointer' | 'touch' | 'keyboard';

/** The `detail` of `tpcontextmenu` */
export interface ContextMenuRequest {
  /** The event behind it: `contextmenu`, or the `pointerdown` of a long press */
  readonly event: MouseEvent;
  readonly source: ContextMenuSource;
  /** What it was on and everything around that, as `composedPath()`, which is empty by the time a long press asks */
  readonly path: readonly EventTarget[];
  /** Where a menu goes in the viewport: at the pointer, or for the keyboard below the start of the focused element */
  readonly x: number;
  readonly y: number;
  /** Keeps the browser's own menu away and, after a long press, the click that lifting the finger would make */
  prevent(): void;
}

/** The context menu event and its `detail`, on elements, documents and windows */
export interface TpContextMenuEventMap {
  /** The user asked for a context menu: a right click, the menu key or Shift+F10, or a long press */
  tpcontextmenu: CustomEvent<ContextMenuRequest>;
}

declare global {
   
  interface ElementEventMap extends TpContextMenuEventMap {}
  interface DocumentEventMap extends TpContextMenuEventMap {}
  interface WindowEventMap extends TpContextMenuEventMap {}
   
}

/** Context menu requests: the browser's own `contextmenu`, and a long press where a finger does not make one */
class ContextMenuRequests {
  /** How long a finger rests before it asks for the menu, in milliseconds */
  static readonly LONG_PRESS = 500;

  /** How far (in CSS pixels) a resting finger may move */
  static readonly TOLERANCE = 10;

  /** What the last press or key says about the `contextmenu` that follows it */
  static readonly #SOURCES: Readonly<Record<string, ContextMenuSource>> = { mouse: 'pointer', pen: 'pointer', touch: 'touch', key: 'keyboard' };

  static readonly requests: (target: EventTarget) => Observable<ContextMenuRequest> = perTarget(target => merge(
    ContextMenuRequests.#native(target),
    // `-webkit-touch-callout` exists on iOS only, where a finger makes no `contextmenu`
    defer(() => (globalThis.CSS?.supports('-webkit-touch-callout', 'none') ? ContextMenuRequests.#longPresses(target) : EMPTY)),
  ).pipe(share()));

  static #native(target: EventTarget): Observable<ContextMenuRequest> {
    const source = merge(
      fromEvent<PointerEvent>(target, 'pointerdown', { capture: true }).pipe(map(event => event.pointerType)),
      fromEvent(target, 'keydown', { capture: true }).pipe(map(() => 'key')),
    ).pipe(map(input => ContextMenuRequests.#SOURCES[input] ?? 'pointer'), startWith('pointer' as const));

    return fromEvent<MouseEvent>(target, 'contextmenu').pipe(
      withLatestFrom(source),
      map(([event, source]) => ({ event, source, path: event.composedPath(), ...ContextMenuRequests.#place(event, source), prevent: () => event.preventDefault() })),
    );
  }

  /** The pointer, or the bottom start corner of the element the keyboard is on */
  static #place(event: MouseEvent, source: ContextMenuSource): { x: number; y: number } {
    const focused = source === 'keyboard' ? (event.composedPath()[0] as Partial<Element>).getBoundingClientRect?.() : undefined;

    return focused ? { x: focused.left, y: focused.bottom } : { x: event.clientX, y: event.clientY };
  }

  static #longPresses(target: EventTarget): Observable<ContextMenuRequest> {
    return fromEvent<PointerEvent>(target, 'pointerdown').pipe(
      filter(down => down.pointerType === 'touch'),
      // A second finger ends the wait of the first, and starts none of its own
      switchMap(down => (down.isPrimary ? ContextMenuRequests.#longPress(down, down.composedPath()) : EMPTY)),
    );
  }

  /** The request of one resting finger: none once it moves, lifts, or the browser takes it to scroll */
  static #longPress(down: PointerEvent, path: readonly EventTarget[]): Observable<ContextMenuRequest> {
    const view: EventTarget = down.view ?? globalThis;
    const ended = merge(
      fromEvent(view, 'pointerup', { capture: true }),
      fromEvent(view, 'pointercancel', { capture: true }),
      fromEvent(view, 'contextmenu', { capture: true }),
      fromEvent<PointerEvent>(view, 'pointermove', { capture: true }).pipe(
        filter(move => Math.hypot(move.clientX - down.clientX, move.clientY - down.clientY) > ContextMenuRequests.TOLERANCE),
      ),
    );

    return timer(ContextMenuRequests.LONG_PRESS).pipe(
      takeUntil(ended),
      map(() => ({ event: down, source: 'touch' as const, path, x: down.clientX, y: down.clientY, prevent: () => ContextMenuRequests.#dropClick(view) })),
    );
  }

  /** Drops the click of the finger that rests now: the one before the next press */
  static #dropClick(view: EventTarget): void {
    fromEvent(view, 'click', { capture: true })
      .pipe(takeUntil(fromEvent(view, 'pointerdown', { capture: true })), take(1))
      .subscribe(click => {
        click.preventDefault();
        click.stopImmediatePropagation();
      });
  }
}

defineEvent('tpcontextmenu', ContextMenuRequests.requests);
