import { area, line } from 'd3-shape';

import { type AreaMark, type BarMark, type LineMark, MarkRules } from '../scene/scene';

/** The drawing calls the geometry needs: a canvas 2D context, or {@link SvgPath} to get SVG path data */
export interface PathTarget {
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  arcTo(x1: number, y1: number, x2: number, y2: number, radius: number): void;
  closePath(): void;
}

/** Collects {@link PathTarget} calls as SVG path data */
export class SvgPath implements PathTarget {
  #data = '';
  #x = 0;
  #y = 0;

  moveTo(x: number, y: number): void {
    this.#data += `M${x},${y}`;
    [this.#x, this.#y] = [x, y];
  }

  lineTo(x: number, y: number): void {
    this.#data += `L${x},${y}`;
    [this.#x, this.#y] = [x, y];
  }

  /**
   * SVG has no arcTo. The corners rounded here are right angles turning clockwise (a bar's outline), so it is a
   * line to the first tangent point and a quarter arc to the second
   */
  arcTo(x1: number, y1: number, x2: number, y2: number, radius: number): void {
    const [inX, inY] = [Math.sign(x1 - this.#x), Math.sign(y1 - this.#y)];
    const [outX, outY] = [Math.sign(x2 - x1), Math.sign(y2 - y1)];
    const [endX, endY] = [x1 + outX * radius, y1 + outY * radius];
    const arc = radius > 0 ? `A${radius},${radius} 0 0 1 ${endX},${endY}` : '';

    this.#data += `L${x1 - inX * radius},${y1 - inY * radius}${arc}`;
    [this.#x, this.#y] = [endX, endY];
  }

  closePath(): void {
    this.#data += 'Z';
  }

  toString(): string {
    return this.#data;
  }
}

/** The shapes of the marks, drawn the same way into a canvas context or SVG path data */
export class MarkGeometry {
  /** A bar with its data end's two corners rounded (4px, less for a small bar), the baseline end square */
  static bar(target: PathTarget, { x, y, width, height, end }: BarMark): void {
    const radius = Math.min(MarkRules.RADIUS, width / 2, height / 2);
    const corner: Readonly<Record<BarMark['end'], readonly [number, number, number, number]>> = {
      top: [radius, radius, 0, 0],
      bottom: [0, 0, radius, radius],
      left: [radius, 0, 0, radius],
      right: [0, radius, radius, 0],
      none: [0, 0, 0, 0],
    };
    const [topLeft, topRight, bottomRight, bottomLeft] = corner[end];

    target.moveTo(x + topLeft, y);
    target.arcTo(x + width, y, x + width, y + height, topRight);
    target.arcTo(x + width, y + height, x, y + height, bottomRight);
    target.arcTo(x, y + height, x, y, bottomLeft);
    target.arcTo(x, y, x + width, y, topLeft);
    target.closePath();
  }

  /** A line through the points, broken at `NaN` */
  static line(target: PathTarget, { points }: LineMark): void {
    line<number>()
      .x(index => points[index * 2] ?? 0)
      .y(index => points[index * 2 + 1] ?? 0)
      .defined(index => Number.isFinite(points[index * 2 + 1]))
      .context(target as unknown as CanvasRenderingContext2D)(MarkGeometry.#indexes(points));
  }

  /** The fill under a line down to the zero line, broken at `NaN` */
  static area(target: PathTarget, { points, base }: AreaMark): void {
    area<number>()
      .x(index => points[index * 2] ?? 0)
      .y0(base)
      .y1(index => points[index * 2 + 1] ?? 0)
      .defined(index => Number.isFinite(points[index * 2 + 1]))
      .context(target as unknown as CanvasRenderingContext2D)(MarkGeometry.#indexes(points));
  }

  /** SVG path data of a mark drawn by one of the methods above */
  static svg<M>(draw: (target: PathTarget, mark: M) => void, mark: M): string {
    const path = new SvgPath();

    draw(path, mark);

    return path.toString();
  }

  static #indexes(points: readonly number[]): number[] {
    return Array.from({ length: points.length / 2 }, (_, index) => index);
  }
}
