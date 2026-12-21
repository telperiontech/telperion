import { PaintRenderingContext2D, PaintSize } from '../paint.type';
import { registerPaintlet } from '../register';

/**
 * Configuration for the Ribbon Paintlet
 */
interface RibbonConfig {
  colors: string[];
  path: number[];
  lines: number;
  lineWidth: number;
  width: number;
  taper: number;
  twist: number;
  skew: number;
  twistOffset: number;
  wave: number;
  waves: number;
  waveOffset: number;
  shading: number;
  fade: number;
  blend: GlobalCompositeOperation;
}

/**
 * Ribbon Paintlet
 * A twisting band of thin parallel strands along a smooth curve, coloured by
 * a gradient that runs along the band. Where the band turns edge-on the
 * strands bunch together and cross over, which gives the silk-like look.
 *
 * One model covers very different backgrounds:
 * - few strands, strong twist, `lighter` blend on a dark background: glowing threads;
 * - many thick strands: an almost solid colour band;
 * - a very wide band that leaves the element: fine hatching in a corner.
 *
 * The centre line is a Catmull-Rom curve through `--tp-ribbon-path`, given as
 * `x y` pairs in fractions of the element size, so the ribbon scales with the
 * element.
 *
 * There is no built-in animation: every property is registered with a type,
 * so CSS animations and transitions interpolate it. The two offsets slide the
 * wave and the twist along the ribbon; animating one from `0` to `1` with
 * `linear` timing loops seamlessly. Lists (`--tp-ribbon-colors`,
 * `--tp-ribbon-path`) interpolate item by item when both ends have the same
 * number of items, otherwise they switch halfway.
 *
 * Custom Properties:
 * - `--tp-ribbon-colors`: Comma-separated colours, spread evenly along the ribbon (default: `#f7a8b8, #c04cfd, #7b5cff`)
 * - `--tp-ribbon-path`: Centre-line points as `x y` pairs in fractions of the element (default: a left-to-right sweep)
 * - `--tp-ribbon-lines`: Number of strands (default: `60`)
 * - `--tp-ribbon-line-width`: Strand width in px (default: `1`)
 * - `--tp-ribbon-width`: Band width as a fraction of the element's shorter side (default: `0.35`)
 * - `--tp-ribbon-taper`: Width at the end relative to the start (default: `1`)
 * - `--tp-ribbon-twist`: Half turns of the band along its length (default: `1`)
 * - `--tp-ribbon-skew`: Half turns the twist lags from one edge of the band to the other, so strands cross at different places (default: `0.3`)
 * - `--tp-ribbon-twist-offset`: Slides the twist along the ribbon; `1` is one full turn (default: `0`)
 * - `--tp-ribbon-wave`: Wave amplitude as a fraction of the shorter side (default: `0.04`)
 * - `--tp-ribbon-waves`: Wave count along the ribbon (default: `1`)
 * - `--tp-ribbon-wave-offset`: Slides the wave along the ribbon; `1` is one wavelength (default: `0`)
 * - `--tp-ribbon-shading`: How much darker the back face is, 0 to 1 (default: `0.6`)
 * - `--tp-ribbon-fade`: Fraction that fades out at each end of the ribbon (default: `0.15`)
 * - `--tp-ribbon-blend`: Composite operation of the strands (default: `source-over`)
 *
 * @example
 * ```css
 * @keyframes drift {
 *   to { --tp-ribbon-wave-offset: 1; --tp-ribbon-twist-offset: 1; }
 * }
 *
 * .hero {
 *   background-color: #1c2742;
 *   background-image: --tp-ribbon();
 *   animation: drift 20s linear infinite;
 *   --tp-ribbon-colors: #f7a8b8, #b04cff;
 *   --tp-ribbon-blend: lighter;
 * }
 * ```
 */
export class RibbonPaintlet {
  static BLEND_MODES = ['source-over', 'lighter', 'screen', 'multiply', 'overlay', 'soft-light'];

  static RIBBON_DEFAULTS: RibbonConfig = {
    colors: ['#f7a8b8', '#c04cfd', '#7b5cff'],
    path: [-0.05, 0.75, 0.35, 0.62, 0.65, 0.45, 1.05, 0.35],
    lines: 60,
    lineWidth: 1,
    width: 0.35,
    taper: 1,
    twist: 1,
    skew: 0.3,
    twistOffset: 0,
    wave: 0.04,
    waves: 1,
    waveOffset: 0,
    shading: 0.6,
    fade: 0.15,
    blend: 'source-over',
  };

  static PROPERTIES = [
    {
      name: '--tp-ribbon-colors',
      syntax: '<color>#',
      inherits: true,
      initialValue: RibbonPaintlet.RIBBON_DEFAULTS.colors.join(', '),
    },
    {
      name: '--tp-ribbon-path',
      syntax: '<number>+',
      inherits: true,
      initialValue: RibbonPaintlet.RIBBON_DEFAULTS.path.join(' '),
    },
    ...([
      ['lines', RibbonPaintlet.RIBBON_DEFAULTS.lines],
      ['line-width', RibbonPaintlet.RIBBON_DEFAULTS.lineWidth],
      ['width', RibbonPaintlet.RIBBON_DEFAULTS.width],
      ['taper', RibbonPaintlet.RIBBON_DEFAULTS.taper],
      ['twist', RibbonPaintlet.RIBBON_DEFAULTS.twist],
      ['skew', RibbonPaintlet.RIBBON_DEFAULTS.skew],
      ['twist-offset', RibbonPaintlet.RIBBON_DEFAULTS.twistOffset],
      ['wave', RibbonPaintlet.RIBBON_DEFAULTS.wave],
      ['waves', RibbonPaintlet.RIBBON_DEFAULTS.waves],
      ['wave-offset', RibbonPaintlet.RIBBON_DEFAULTS.waveOffset],
      ['shading', RibbonPaintlet.RIBBON_DEFAULTS.shading],
      ['fade', RibbonPaintlet.RIBBON_DEFAULTS.fade],
    ] as const).map(([key, initialValue]) => ({
      name: `--tp-ribbon-${key}`,
      syntax: '<number>',
      inherits: true,
      initialValue,
    })),
    {
      name: '--tp-ribbon-blend',
      syntax: RibbonPaintlet.BLEND_MODES.join(' | '),
      inherits: true,
      initialValue: RibbonPaintlet.RIBBON_DEFAULTS.blend,
    },
  ];

  static get inputProperties(): string[] {
    return this.PROPERTIES.map((prop) => prop.name);
  }

  /** Upper bound on strands. */
  #MAX_LINES = 400;

  /** Points sampled along the centre line. */
  #SAMPLES = 96;

  /**
   * Fewest gradient stops per strand that carry its colour, shading and end
   * fade. Raised to a multiple of the colour gaps, so every colour gets a stop.
   */
  #MIN_STOPS = 12;

  #getConfig(properties: StylePropertyMapReadOnly): RibbonConfig {
    const d = RibbonPaintlet.RIBBON_DEFAULTS;
    const num = (key: string, fallback: number) => {
      const value = parseFloat(properties.get(`--tp-ribbon-${key}`)?.toString() ?? '');

      return Number.isFinite(value) ? value : fallback;
    };
    // A list property comes back as one value per item.
    const colors = properties.getAll('--tp-ribbon-colors').map((color) => String(color).trim()).filter(Boolean);
    // A `<number>+` list may also come back as one value holding all items.
    const path = properties.getAll('--tp-ribbon-path')
      .map(String)
      .join(' ')
      .split(/[\s,]+/)
      .map(parseFloat)
      .filter(Number.isFinite);
    const blend = properties.get('--tp-ribbon-blend')?.toString().trim() ?? '';

    return {
      colors: colors.length ? colors : d.colors,
      path: path.length >= 4 ? path.slice(0, path.length - (path.length % 2)) : d.path,
      lines: num('lines', d.lines),
      lineWidth: num('line-width', d.lineWidth),
      width: num('width', d.width),
      taper: num('taper', d.taper),
      twist: num('twist', d.twist),
      skew: num('skew', d.skew),
      twistOffset: num('twist-offset', d.twistOffset),
      wave: num('wave', d.wave),
      waves: num('waves', d.waves),
      waveOffset: num('wave-offset', d.waveOffset),
      shading: num('shading', d.shading),
      fade: num('fade', d.fade),
      blend: (RibbonPaintlet.BLEND_MODES.includes(blend) ? blend : d.blend) as GlobalCompositeOperation,
    };
  }

  paint(
    ctx: PaintRenderingContext2D,
    { width, height }: PaintSize,
    properties: StylePropertyMapReadOnly
  ): void {
    if (width <= 0 || height <= 0) return;

    const config = this.#getConfig(properties);
    const centre = this.#centreLine(config, width, height);

    ctx.globalCompositeOperation = config.blend;
    // Strokes thinner than 1px are drawn as hairlines, segment by segment, so
    // every joint is painted twice and shows as a dot. Draw at least 1px and
    // let `#strandGradient` thin it out through alpha instead.
    ctx.lineWidth = Math.max(1, config.lineWidth);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    this.#drawStrands(ctx, config, centre, Math.min(width, height));

    ctx.globalCompositeOperation = 'source-over';
  }

  /**
   * Sample the centre line in px, with its unit normals, and displace it by
   * the travelling wave.
   */
  #centreLine(config: RibbonConfig, width: number, height: number): { xs: number[]; ys: number[]; nx: number[]; ny: number[] } {
    const amplitude = config.wave * Math.min(width, height);
    const px: number[] = [];
    const py: number[] = [];

    for (let i = 0; i < config.path.length; i += 2) {
      px.push(config.path[i] * width);
      py.push(config.path[i + 1] * height);
    }

    const xs: number[] = [];
    const ys: number[] = [];
    const nx: number[] = [];
    const ny: number[] = [];

    for (let s = 0; s <= this.#SAMPLES; s++) {
      const u = s / this.#SAMPLES;
      const [x, y] = this.#catmullRom(px, py, u);
      const [x2, y2] = this.#catmullRom(px, py, Math.min(1, u + 1e-3));
      const [x1, y1] = this.#catmullRom(px, py, Math.max(0, u - 1e-3));
      const length = Math.hypot(x2 - x1, y2 - y1) || 1;
      const normalX = -(y2 - y1) / length;
      const normalY = (x2 - x1) / length;
      const shift = amplitude * Math.sin(Math.PI * 2 * (config.waves * u - config.waveOffset));

      xs.push(x + normalX * shift);
      ys.push(y + normalY * shift);
      nx.push(normalX);
      ny.push(normalY);
    }

    return { xs, ys, nx, ny };
  }

  /**
   * Stroke every strand as one path. A strand sits at a fixed place across
   * the band; the band's turn around its centre line squeezes that offset by
   * `cos θ`, and the back face (`cos θ < 0`) is drawn fainter. `skew` shifts
   * θ a little per strand, so they do not all cross at one point.
   *
   * Colour, shading and end fade all change along the strand, so they go into
   * one gradient per strand instead of a `globalAlpha` per piece: pieces show
   * as bands and seams across the strands.
   */
  #drawStrands(
    ctx: PaintRenderingContext2D,
    config: RibbonConfig,
    { xs, ys, nx, ny }: { xs: number[]; ys: number[]; nx: number[]; ny: number[] },
    shorterSide: number
  ): void {
    const lines = Math.min(this.#MAX_LINES, Math.max(1, Math.round(config.lines)));
    const bandWidth = config.width * shorterSide;
    const gaps = Math.max(1, config.colors.length - 1);
    const stops = gaps * Math.ceil(this.#MIN_STOPS / gaps);
    const tints = this.#tints(config.colors, stops);

    for (let line = 0; line < lines; line++) {
      const across = lines === 1 ? 0 : (line / (lines - 1)) * 2 - 1;
      const sx: number[] = [];
      const sy: number[] = [];
      const cos: number[] = [];

      ctx.beginPath();

      for (let s = 0; s <= this.#SAMPLES; s++) {
        const u = s / this.#SAMPLES;
        // The band's turn here; `skew` lags it across the band.
        const turn = Math.cos(Math.PI * (config.twist * u + 2 * config.twistOffset + config.skew * (across + 1) / 2));
        const offset = across * (bandWidth / 2) * (1 + (config.taper - 1) * u) * turn;

        cos.push(turn);
        sx.push(xs[s] + nx[s] * offset);
        sy.push(ys[s] + ny[s] * offset);
        ctx.lineTo(sx[s], sy[s]);
      }

      ctx.strokeStyle = this.#strandGradient(ctx, config, tints, sx, sy, cos);
      ctx.stroke();
    }
  }

  /**
   * Gradient from the first to the last point of a strand. Each stop sits
   * where its sample projects onto that line (kept increasing, so a path that
   * turns back stays valid) and carries the colour there, faded by the
   * shading, the end fade and, for strands under 1px, their coverage.
   */
  #strandGradient(
    ctx: PaintRenderingContext2D,
    config: RibbonConfig,
    tints: string[],
    sx: number[],
    sy: number[],
    cos: number[]
  ): CanvasGradient {
    const last = sx.length - 1;
    const dx = sx[last] - sx[0];
    const dy = sy[last] - sy[0];
    const lengthSq = dx * dx + dy * dy || 1;
    const gradient = ctx.createLinearGradient(sx[0], sy[0], sx[last], sy[last]);
    const coverage = Math.min(1, Math.max(0, config.lineWidth));
    let previous = 0;

    const stops = tints.length - 1;

    for (let k = 0; k <= stops; k++) {
      const s = Math.round((k / stops) * this.#SAMPLES);
      const projected = ((sx[s] - sx[0]) * dx + (sy[s] - sy[0]) * dy) / lengthSq;
      const position = Math.min(1, Math.max(previous, projected));
      const alpha = coverage * this.#endFade(config.fade, s / this.#SAMPLES) * (1 - config.shading * (1 - cos[s]) / 2);

      previous = position;
      gradient.addColorStop(position, `rgb(from ${tints[k]} r g b / calc(alpha * ${alpha.toFixed(3)}))`);
    }

    return gradient;
  }

  /**
   * The ribbon's colour at each of `stops + 1` gradient stops: the colours
   * spread evenly along its length and mixed in between.
   */
  #tints(colors: string[], stops: number): string[] {
    const spans = colors.length - 1;

    return Array.from({ length: stops + 1 }, (_, k) => {
      const position = (k / stops) * spans;
      const i = Math.min(Math.floor(position), Math.max(0, spans - 1));
      const next = colors[Math.min(i + 1, spans)];
      const share = (1 - (position - i)) * 100;

      return `color-mix(in oklab, ${colors[i]} ${share.toFixed(2)}%, ${next})`;
    });
  }

  /**
   * Smooth 0 → 1 ramp over `fade` at both ends of the ribbon.
   */
  #endFade(fade: number, u: number): number {
    const ramp = (v: number) => {
      const k = Math.min(1, Math.max(0, v / Math.max(fade, 1e-6)));

      return k * k * (3 - 2 * k);
    };

    return ramp(u) * ramp(1 - u);
  }

  /**
   * Point at `u` in [0, 1] on the Catmull-Rom curve through the points,
   * with the end points repeated so the curve starts and ends on them.
   */
  #catmullRom(px: number[], py: number[], u: number): [number, number] {
    const segments = px.length - 1;
    const position = Math.min(segments - 1e-9, Math.max(0, u * segments));
    const i = Math.floor(position);
    const f = position - i;
    const at = (values: number[], index: number) => values[Math.min(segments, Math.max(0, index))];
    const blend = (values: number[]) => {
      const p0 = at(values, i - 1);
      const p1 = at(values, i);
      const p2 = at(values, i + 1);
      const p3 = at(values, i + 2);

      return 0.5 * (
        2 * p1 +
        (p2 - p0) * f +
        (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f +
        (3 * p1 - p0 - 3 * p2 + p3) * f * f * f
      );
    };

    return [blend(px), blend(py)];
  }
}

// Auto-register the paintlet when module loads
// No built-in animation: animate the typed properties with CSS instead.
registerPaintlet({
  name: 'tp-ribbon',
  worklet: RibbonPaintlet,
});
