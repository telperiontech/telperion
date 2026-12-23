import { type AreaMark, type BarMark, type DotMark, type LineMark, type Mark, MarkRules, type Rule, type Scene } from '../scene/scene';
import { MarkGeometry } from './geometry';
import type { SceneColors } from './scene-colors';

/** A 2D context on the main thread or in a worker */
export type Context2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/** Paints a scene on a 2D context with the same mark rules as the SVG engine; used in the canvas worker */
export class CanvasPaint {
  /** Sizes the backing store to the device pixels and paints the whole plot */
  static paint(context: Context2D, scene: Scene, colors: SceneColors, dpr: number): void {
    const canvas = context.canvas;

    canvas.width = Math.max(1, Math.round(scene.width * dpr));
    canvas.height = Math.max(1, Math.round(scene.height * dpr));
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.clearRect(0, 0, scene.width, scene.height);
    scene.grid.forEach(rule => CanvasPaint.#rule(context, rule, colors.grid, dpr));
    scene.marks.forEach(mark => CanvasPaint.#marks[mark.type](context, mark as never, colors));
    CanvasPaint.#rule(context, scene.zero, colors.zero, dpr);
  }

  static readonly #marks: { readonly [T in Mark['type']]: (context: Context2D, mark: Extract<Mark, { type: T }>, colors: SceneColors) => void } = {
    bar: (context, mark: BarMark, colors) => {
      context.beginPath();
      MarkGeometry.bar(context, mark);
      context.fillStyle = CanvasPaint.#color(colors, mark.series);
      context.fill();
    },
    line: (context, mark: LineMark, colors) => {
      context.beginPath();
      MarkGeometry.line(context, mark);
      context.lineWidth = MarkRules.LINE;
      context.lineJoin = 'round';
      context.lineCap = 'round';
      context.strokeStyle = CanvasPaint.#color(colors, mark.series);
      context.stroke();
    },
    area: (context, mark: AreaMark, colors) => {
      context.beginPath();
      MarkGeometry.area(context, mark);
      context.globalAlpha = MarkRules.AREA_OPACITY;
      context.fillStyle = CanvasPaint.#color(colors, mark.series);
      context.fill();
      context.globalAlpha = 1;
    },
    dot: (context, mark: DotMark, colors) => {
      context.beginPath();
      context.arc(mark.x, mark.y, MarkRules.DOT, 0, Math.PI * 2);
      context.lineWidth = MarkRules.RING * 2;
      context.strokeStyle = colors.surface;
      context.stroke();
      context.fillStyle = CanvasPaint.#color(colors, mark.series);
      context.fill();
    },
  };

  /** A 1-device-pixel hairline on the pixel grid */
  static #rule(context: Context2D, { x1, y1, x2, y2 }: Rule, color: string, dpr: number): void {
    const snap = (value: number) => (Math.round(value * dpr) + 0.5) / dpr;

    context.beginPath();
    context.moveTo(snap(x1), snap(y1));
    context.lineTo(snap(x2), snap(y2));
    context.lineWidth = 1 / dpr;
    context.strokeStyle = color;
    context.stroke();
  }

  static #color(colors: SceneColors, series: string): string {
    return colors.series[series] ?? 'transparent';
  }
}
