/// <reference lib="webworker" />
import { Subscribe, WorkerMessageHost } from '@telperion/messenger/worker';
import { asapScheduler, auditTime, filter, fromEvent, groupBy, map, merge, mergeMap, type Observable, scan, shareReplay, startWith, takeUntil, withLatestFrom } from 'rxjs';

import { CanvasPaint, type Context2D } from './canvas-paint';
import { type AttachMessage, type DrawMessage, CanvasTopics } from './canvas-messages';

/**
 * The canvas worker: one per page, shared by every `engine="canvas"` chart. It keeps each chart's
 * `OffscreenCanvas` by id and paints the latest scene of each chart once per task.
 */
export class CanvasWorkerHost extends WorkerMessageHost {
  /** The scenes to paint */
  @Subscribe(CanvasTopics.DRAW)
  draws(): Observable<DrawMessage> {
    return null!;
  }

  /** The charts that went away */
  @Subscribe(CanvasTopics.DETACH)
  detaches(): Observable<string> {
    return null!;
  }

  /** The canvases handed over by raw `postMessage`, which messenger ignores */
  static attaches(scope: EventTarget): Observable<AttachMessage> {
    return fromEvent<MessageEvent>(scope, 'message').pipe(
      map(({ data }) => data as Partial<AttachMessage> | null),
      filter((data): data is AttachMessage => data?.type === CanvasTopics.ATTACH),
    );
  }

  /** Paints in `scope` (the worker's global scope) until it ends */
  static run(scope: EventTarget): void {
    const host = new CanvasWorkerHost();
    const contexts$ = merge(
      CanvasWorkerHost.attaches(scope).pipe(map(({ id, canvas }) => (contexts: Map<string, Context2D>) => new Map(contexts).set(id, canvas.getContext('2d') as Context2D))),
      host.detaches().pipe(map(id => (contexts: Map<string, Context2D>) => new Map([...contexts].filter(([key]) => key !== id)))),
    ).pipe(
      scan((contexts, change) => change(contexts), new Map<string, Context2D>()),
      startWith(new Map<string, Context2D>()),
      shareReplay(1),
    );

    contexts$.subscribe();
    host
      .draws()
      .pipe(
        groupBy(({ id }) => id),
        mergeMap(draws => draws.pipe(auditTime(0, asapScheduler), takeUntil(host.detaches().pipe(filter(id => id === draws.key))))),
        withLatestFrom(contexts$),
      )
      .subscribe(([{ id, scene, colors, dpr }, contexts]) => [contexts.get(id)].filter(Boolean).forEach(context => CanvasPaint.paint(context as Context2D, scene, colors, dpr)));
  }
}

CanvasWorkerHost.run(self);
