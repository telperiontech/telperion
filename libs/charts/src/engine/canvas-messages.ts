import type { Scene } from '../scene/scene';
import type { SceneColors } from './scene-colors';

/** The one message posted by hand: it carries the transferred `OffscreenCanvas`, which messenger cannot transfer */
export interface AttachMessage {
  readonly type: 'tpc-canvas-attach';
  readonly id: string;
  readonly canvas: OffscreenCanvas;
}

/** A scene to paint on a chart's canvas: the latest one per chart wins */
export interface DrawMessage {
  readonly id: string;
  readonly scene: Scene;
  readonly colors: SceneColors;
  readonly dpr: number;
}

/** The topics messenger carries between the charts and the worker */
export class CanvasTopics {
  static readonly ATTACH = 'tpc-canvas-attach' as const;
  static readonly DRAW = 'tpc-canvas-draw';
  static readonly DETACH = 'tpc-canvas-detach';
}
