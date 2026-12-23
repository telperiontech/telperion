import { Publish, WorkerMessageClient } from '@telperion/messenger/worker';

import { type AttachMessage, type DrawMessage, CanvasTopics } from './canvas-messages';

/**
 * The main-thread side of the canvas engine: one shared module worker per page, created on first use. A chart
 * hands its canvas over with {@link attach}, then publishes scenes with `draw` and leaves with `detach`.
 */
export class CanvasEngine extends WorkerMessageClient {
  static #shared?: { readonly worker: Worker; readonly engine: CanvasEngine };

  /** The page's engine and its worker */
  static shared(): { readonly worker: Worker; readonly engine: CanvasEngine } {
    CanvasEngine.#shared ??= CanvasEngine.#create();

    return CanvasEngine.#shared;
  }

  /** Transfers `canvas` to the worker: raw `postMessage`, since an `OffscreenCanvas` must be in the transfer list */
  static attach(id: string, canvas: HTMLCanvasElement): CanvasEngine {
    const { worker, engine } = CanvasEngine.shared();
    const offscreen = canvas.transferControlToOffscreen();
    const message: AttachMessage = { type: CanvasTopics.ATTACH, id, canvas: offscreen };

    worker.postMessage(message, [offscreen]);

    return engine;
  }

  /** Paints a scene on a chart's canvas; the latest one per chart wins */
  @Publish(CanvasTopics.DRAW)
  draw(_message: DrawMessage): void {}

  /** Forgets a chart's canvas */
  @Publish(CanvasTopics.DETACH)
  detach(_id: string): void {}

  static #create(): { readonly worker: Worker; readonly engine: CanvasEngine } {
    const worker = new Worker(new URL('./canvas-worker.js', import.meta.url), { type: 'module' });

    return { worker, engine: new CanvasEngine(worker) };
  }
}
