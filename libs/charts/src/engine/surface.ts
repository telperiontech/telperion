import { html, type TemplateResult } from 'lit';

import type { Scene } from '../scene/scene';
import { CanvasEngine } from './canvas-engine';
import type { SceneColors } from './scene-colors';
import { SvgEngine } from './svg-engine';

/** Which engine draws a chart */
export type ChartEngine = 'svg' | 'canvas';

/** What a chart puts in its plot, and how a new scene reaches it: the one shape both engines take */
export interface Surface {
  /** The plot's content for a scene */
  template(scene: Scene, colors: SceneColors): unknown;
  /** Called whenever the scene or the colours change */
  draw(scene: Scene, colors: SceneColors): void;
}

/** The SVG engine: the template is the drawing, so there is nothing to send */
class SvgSurface implements Surface {
  template(scene: Scene, colors: SceneColors): unknown {
    return SvgEngine.render(scene, colors);
  }

  draw(): void {
    /* the template already drew it */
  }
}

/** The canvas engine: a canvas handed to the worker for this connection, and the scenes sent after it */
class CanvasSurface implements Surface {
  readonly #canvas = Object.assign(document.createElement('canvas'), { className: 'engine' });
  readonly #engine: CanvasEngine;

  constructor(
    readonly id: string,
    ended: AbortSignal,
  ) {
    this.#engine = CanvasEngine.attach(id, this.#canvas);
    ended.addEventListener('abort', () => this.#engine.detach(id), { once: true });
  }

  template(): TemplateResult {
    return html`${this.#canvas}`;
  }

  draw(scene: Scene, colors: SceneColors): void {
    this.#engine.draw({ id: this.id, scene, colors, dpr: globalThis.devicePixelRatio || 1 });
  }
}

/** Creates the surface of an engine for one connection of a chart */
export class Surfaces {
  static readonly #create: Readonly<Record<ChartEngine, (id: string, ended: AbortSignal) => Surface>> = {
    svg: () => new SvgSurface(),
    canvas: (id, ended) => new CanvasSurface(id, ended),
  };

  /** The engines this browser can run: canvas needs a canvas it can hand to a worker */
  static readonly #supported: ReadonlySet<ChartEngine> = new Set<ChartEngine>(
    globalThis.HTMLCanvasElement && 'transferControlToOffscreen' in HTMLCanvasElement.prototype ? ['svg', 'canvas'] : ['svg'],
  );

  /** The surface; an unknown engine name, or one this browser cannot run, draws with SVG */
  static create(engine: string | null | undefined, id: string, ended: AbortSignal): Surface {
    return Surfaces.#create[Surfaces.#supported.has(engine as ChartEngine) ? (engine as ChartEngine) : 'svg'](id, ended);
  }

  /** Whether this browser can draw with `engine`; otherwise a chart that asks for it draws with SVG */
  static supports(engine: ChartEngine): boolean {
    return Surfaces.#supported.has(engine);
  }
}
