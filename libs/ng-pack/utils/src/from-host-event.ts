import { ElementRef, inject } from '@angular/core';
import { fromEvent, type Observable } from 'rxjs';

/**
 * The DOM events of the host element (or of `target`) as an `Observable`, to declare an output for
 * an event a template cannot bind, such as a custom element's `cevik:item-open` (Angular reads
 * `(cevik:item-open)` as event `item-open` on a global target named `cevik`).
 *
 * Call it in an injection context, e.g. a field of a directive, and hand it to `outputFromObservable`
 * (Angular only sees outputs declared by `output()` / `outputFromObservable()` themselves). The
 * listener is added while the output has subscribers, so it goes away with the directive:
 *
 * ```ts
 * @Directive({ selector: 'cevik-board' })
 * export class BoardEvents {
 *   readonly itemOpen = outputFromObservable(fromHostEvent<CustomEvent<BoardItem>>('cevik:item-open'));
 * }
 * ```
 * ```html
 * <cevik-board (itemOpen)="open($event.detail)"></cevik-board>
 * ```
 *
 * @param name The event's name, as passed to `addEventListener`
 * @param target Where to listen; the host element by default
 * @returns The events, one emission each
 */
export function fromHostEvent<E extends Event = Event>(name: string, target?: EventTarget): Observable<E> {
  return fromEvent<E>(target ?? inject<ElementRef<EventTarget>>(ElementRef).nativeElement, name);
}
