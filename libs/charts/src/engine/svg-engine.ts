import { svg, type SVGTemplateResult } from 'lit';

import { type AreaMark, type BarMark, type DotMark, type LineMark, type Mark, MarkRules, type Rule, type Scene } from '../scene/scene';
import { MarkGeometry } from './geometry';
import type { SceneColors } from './scene-colors';

/** The default engine: the scene as Lit `svg` templates in CSS px */
export class SvgEngine {
  /** The whole plot */
  static render(scene: Scene, colors: SceneColors): SVGTemplateResult {
    return svg`<svg class="engine" width=${scene.width} height=${scene.height} viewBox="0 0 ${scene.width} ${scene.height}" aria-hidden="true" focusable="false">
      ${scene.grid.map(rule => SvgEngine.#rule(rule, colors.grid))}
      ${scene.marks.map(mark => SvgEngine.#marks[mark.type](mark as never, colors))}
      ${SvgEngine.#rule(scene.zero, colors.zero)}
    </svg>`;
  }

  /** One template per mark type */
  static readonly #marks: { readonly [T in Mark['type']]: (mark: Extract<Mark, { type: T }>, colors: SceneColors) => SVGTemplateResult } = {
    bar: (mark: BarMark, colors) => svg`<path d=${MarkGeometry.svg(MarkGeometry.bar, mark)} fill=${SvgEngine.#color(colors, mark.series)} />`,
    line: (mark: LineMark, colors) =>
      svg`<path d=${MarkGeometry.svg(MarkGeometry.line, mark)} fill="none" stroke=${SvgEngine.#color(colors, mark.series)} stroke-width=${MarkRules.LINE} stroke-linejoin="round" stroke-linecap="round" />`,
    area: (mark: AreaMark, colors) => svg`<path d=${MarkGeometry.svg(MarkGeometry.area, mark)} fill=${SvgEngine.#color(colors, mark.series)} fill-opacity=${MarkRules.AREA_OPACITY} />`,
    dot: (mark: DotMark, colors) =>
      svg`<circle cx=${mark.x} cy=${mark.y} r=${MarkRules.DOT} fill=${SvgEngine.#color(colors, mark.series)} stroke=${colors.surface} stroke-width=${MarkRules.RING * 2} paint-order="stroke" />`,
  };

  static #rule({ x1, y1, x2, y2 }: Rule, color: string): SVGTemplateResult {
    return svg`<line x1=${x1} y1=${y1} x2=${x2} y2=${y2} stroke=${color} stroke-width="1" shape-rendering="crispEdges" />`;
  }

  static #color(colors: SceneColors, series: string): string {
    return colors.series[series] ?? 'transparent';
  }
}
