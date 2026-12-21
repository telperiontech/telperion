import type { Meta, StoryObj } from '@storybook/web-components';
import { html, nothing } from 'lit';
import './ribbon.paintlet';

/**
 * Story arguments: the paintlet's properties, plus the element around it
 * and the CSS that animates it.
 */
interface RibbonStoryArgs {
  colors: string;
  path: string;
  lines: number;
  lineWidth: number;
  ribbonWidth: number;
  taper: number;
  twist: number;
  skew: number;
  twistOffset: number;
  wave: number;
  waves: number;
  waveOffset: number;
  shading: number;
  fade: number;
  blend: string;
  /** Container background colour (not part of the paintlet) */
  background: string;
  /** Background layers under the ribbon, e.g. a gradient (not part of the paintlet) */
  backdrop: string;
  /** CSS `animation` of the element */
  animation: string;
  /** Extra CSS for the story: its `@keyframes`, a `:hover` rule, … */
  css: string;
  /** Class of the element, for selectors in `css` */
  className: string;
  width: number;
  height: number;
}

const range = (min: number, max: number, step: number) => ({ control: { type: 'range' as const, min, max, step } });
const meta: Meta<RibbonStoryArgs> = {
  title: 'Paintlets/Ribbon',
  tags: ['autodocs'],
  argTypes: {
    colors: { control: 'text', description: 'Comma-separated colours along the ribbon' },
    path: { control: 'text', description: 'Centre-line points as `x y` pairs in fractions of the element' },
    lines: { ...range(1, 400, 1), description: 'Number of strands' },
    lineWidth: { ...range(0.25, 8, 0.25), description: 'Strand width in px' },
    ribbonWidth: { ...range(0.02, 3, 0.01), description: "Band width as a fraction of the element's shorter side" },
    taper: { ...range(0, 4, 0.05), description: 'Width at the end relative to the start' },
    twist: { ...range(0, 4, 0.05), description: 'Half turns of the band along its length' },
    skew: { ...range(0, 2, 0.05), description: 'Half turns the twist lags across the band' },
    twistOffset: { ...range(0, 1, 0.01), description: 'Slides the twist along the ribbon; 1 is one full turn' },
    wave: { ...range(0, 0.3, 0.005), description: 'Wave amplitude as a fraction of the shorter side' },
    waves: { ...range(0, 4, 0.25), description: 'Wave count along the ribbon' },
    waveOffset: { ...range(0, 1, 0.01), description: 'Slides the wave along the ribbon; 1 is one wavelength' },
    shading: { ...range(0, 1, 0.05), description: 'How much darker the back face is' },
    fade: { ...range(0, 0.5, 0.01), description: 'Fraction that fades out at each end' },
    blend: {
      control: 'select',
      options: ['source-over', 'lighter', 'screen', 'multiply', 'overlay', 'soft-light'],
      description: 'Composite operation of the strands',
    },
    background: { control: 'color', description: 'Container background colour (not part of the paintlet)' },
    backdrop: { control: 'text', description: 'Background layers under the ribbon (not part of the paintlet)' },
    animation: { control: 'text', description: 'CSS `animation` of the element; `none` to stop it' },
    css: { control: 'text', description: 'Extra CSS of the story: its `@keyframes`, a `:hover` rule' },
    className: { control: false },
    width: { ...range(200, 1200, 50), description: 'Container width' },
    height: { ...range(200, 700, 50), description: 'Container height' },
  },
  parameters: {
    docs: {
      description: {
        component: `
# Ribbon Paintlet

A twisting band of thin parallel strands along a smooth curve. Where the band turns edge-on the strands
bunch together and cross over. The same model gives glowing threads, an almost solid colour band or fine
hatching, depending on the strand count, width and scale.

## CSS Custom Properties

- \`--tp-ribbon-colors\`: Comma-separated colours, spread evenly along the ribbon
- \`--tp-ribbon-path\`: Centre-line points as \`x y\` pairs in fractions of the element (Catmull-Rom curve)
- \`--tp-ribbon-lines\`: Number of strands
- \`--tp-ribbon-line-width\`: Strand width in px
- \`--tp-ribbon-width\`: Band width as a fraction of the element's shorter side
- \`--tp-ribbon-taper\`: Width at the end relative to the start
- \`--tp-ribbon-twist\`: Half turns of the band along its length
- \`--tp-ribbon-skew\`: Half turns the twist lags across the band, so strands cross at different places
- \`--tp-ribbon-twist-offset\`: Slides the twist along the ribbon; \`1\` is one full turn
- \`--tp-ribbon-wave\` / \`--tp-ribbon-waves\`: Wave amplitude and count
- \`--tp-ribbon-wave-offset\`: Slides the wave along the ribbon; \`1\` is one wavelength
- \`--tp-ribbon-shading\`: How much darker the back face is (0 to 1)
- \`--tp-ribbon-fade\`: Fraction that fades out at each end
- \`--tp-ribbon-blend\`: Composite operation of the strands

## Animation

There is no built-in animation: every property is typed, so animate any of them with CSS.
The offsets loop seamlessly from \`0\` to \`1\` with \`linear\` timing:

\`\`\`css
@keyframes drift {
  to { --tp-ribbon-wave-offset: 1; --tp-ribbon-twist-offset: 1; }
}

.hero {
  background-image: --tp-ribbon();
  animation: drift 20s linear infinite;
}
\`\`\`

Lists (\`--tp-ribbon-colors\`, \`--tp-ribbon-path\`) interpolate item by item only when both ends have the
same number of items; otherwise they switch halfway.
        `,
      },
    },
  },
};

export default meta;
type Story = StoryObj<RibbonStoryArgs>;

const ribbonStyle = (args: RibbonStoryArgs) => [
  `width: ${args.width}px`,
  `height: ${args.height}px`,
  'border-radius: 12px',
  `background-color: ${args.background}`,
  `background-image: --tp-ribbon(), ${args.backdrop}`,
  `animation: ${args.animation}`,
  `--tp-ribbon-colors: ${args.colors}`,
  `--tp-ribbon-path: ${args.path}`,
  `--tp-ribbon-lines: ${args.lines}`,
  `--tp-ribbon-line-width: ${args.lineWidth}`,
  `--tp-ribbon-width: ${args.ribbonWidth}`,
  `--tp-ribbon-taper: ${args.taper}`,
  `--tp-ribbon-twist: ${args.twist}`,
  `--tp-ribbon-skew: ${args.skew}`,
  `--tp-ribbon-twist-offset: ${args.twistOffset}`,
  `--tp-ribbon-wave: ${args.wave}`,
  `--tp-ribbon-waves: ${args.waves}`,
  `--tp-ribbon-wave-offset: ${args.waveOffset}`,
  `--tp-ribbon-shading: ${args.shading}`,
  `--tp-ribbon-fade: ${args.fade}`,
  `--tp-ribbon-blend: ${args.blend}`,
].join('; ');

const renderRibbon = (args: RibbonStoryArgs) => html`
  ${args.css ? html`<style>${args.css}</style>` : nothing}
  <div class=${args.className} style=${ribbonStyle(args)}></div>
`;

/** Glowing threads on a dark background; most animation stories start from it. */
const threads: RibbonStoryArgs = {
  colors: '#f7a8b8, #e070c0, #b04cff, #7b5cff',
  path: '0.05 0.68  0.35 0.62  0.65 0.5  0.98 0.42',
  lines: 60,
  lineWidth: 0.75,
  ribbonWidth: 0.3,
  taper: 1.6,
  twist: 1.2,
  skew: 0.35,
  twistOffset: 0,
  wave: 0.05,
  waves: 1,
  waveOffset: 0,
  shading: 0.7,
  fade: 0.2,
  blend: 'lighter',
  background: '#1c2742',
  backdrop: 'none',
  animation: 'none',
  css: '',
  className: 'ribbon',
  width: 900,
  height: 450,
};

const story = (description: string, args: Partial<RibbonStoryArgs>): Story => ({
  args: { ...threads, ...args },
  render: renderRibbon,
  parameters: { docs: { description: { story: description } } },
});

// Looks

export const Threads = story(
  'Glowing threads on a dark background: few strands, strong twist, `lighter` blend. Wave and twist drift together.',
  {
    animation: 'ribbon-drift 20s linear infinite',
    css: '@keyframes ribbon-drift { to { --tp-ribbon-wave-offset: 1; --tp-ribbon-twist-offset: 1; } }',
  }
);

export const Silk = story('A very wide band seen up close: only a fine strand texture over a warm gradient is left.', {
  colors: '#ff8ad8, #c05cff, #ffb04a',
  path: '-0.2 1.1  0.3 0.6  0.8 0.3  1.2 -0.1',
  lines: 140,
  lineWidth: 0.6,
  ribbonWidth: 0.9,
  taper: 1.4,
  twist: 0.8,
  wave: 0.03,
  shading: 0.5,
  fade: 0.1,
  blend: 'screen',
  background: '#ffb347',
  backdrop: 'linear-gradient(110deg, #f6a0ff 0%, #ffb347 40%, #ffc93c 100%)',
  animation: 'ribbon-silk 40s linear infinite',
  css: '@keyframes ribbon-silk { to { --tp-ribbon-wave-offset: 1; } }',
});

const hatching: Partial<RibbonStoryArgs> = {
  colors: '#ff6fae, #b48cff, #9a7bff',
  path: '0.55 1.25  0.85 0.75  1.25 0.2',
  lines: 50,
  lineWidth: 1,
  ribbonWidth: 0.9,
  taper: 1,
  twist: 0,
  skew: 0,
  wave: 0,
  shading: 0,
  fade: 0,
  blend: 'source-over',
  background: '#ececf1',
};

export const Hatching = story('A flat band crossing a corner: plain diagonal hatching. Nothing moves, so nothing is animated.', hatching);

export const HatchingDrift = story('The same hatching with a long, shallow wave: the lines bend slowly in the corner.', {
  ...hatching,
  wave: 0.012,
  waves: 0.5,
  animation: 'ribbon-hatching 36s linear infinite',
  css: '@keyframes ribbon-hatching { to { --tp-ribbon-wave-offset: 1; } }',
});

export const Sweep = story('Many thick strands: an almost solid colour band sweeping across a hero.', {
  colors: '#9ec5ff, #b06cff, #ff6fb5, #ffa53a',
  path: '0.35 -0.15  0.55 0.25  0.8 0.6  1.05 1.15',
  lines: 110,
  lineWidth: 5,
  ribbonWidth: 0.55,
  taper: 1.8,
  twist: 0.6,
  skew: 0.35,
  wave: 0.03,
  shading: 0.25,
  fade: 0.05,
  blend: 'source-over',
  background: '#ececf1',
  animation: 'ribbon-sweep 24s linear infinite',
  css: '@keyframes ribbon-sweep { to { --tp-ribbon-wave-offset: 1; } }',
});

// One property at a time

export const FlowingWave = story('`--tp-ribbon-wave-offset` from 0 to 1, linear: the wave travels along the ribbon and loops seamlessly.', {
  twist: 0.4,
  wave: 0.08,
  waves: 1.5,
  animation: 'ribbon-flow 6s linear infinite',
  css: '@keyframes ribbon-flow { to { --tp-ribbon-wave-offset: 1; } }',
});

export const RollingTwist = story('`--tp-ribbon-twist-offset` from 0 to 1, linear: the crossing slides along the ribbon.', {
  wave: 0,
  animation: 'ribbon-roll 10s linear infinite',
  css: '@keyframes ribbon-roll { to { --tp-ribbon-twist-offset: 1; } }',
});

export const Drift = story(
  'Wave and twist on their own animations with unrelated durations, so the motion never repeats exactly.',
  {
    animation: 'ribbon-drift-wave 17s linear infinite, ribbon-drift-twist 43s linear infinite',
    css: `
      @keyframes ribbon-drift-wave { to { --tp-ribbon-wave-offset: 1; } }
      @keyframes ribbon-drift-twist { to { --tp-ribbon-twist-offset: 1; } }
    `,
  }
);

export const Breathing = story('`--tp-ribbon-width` back and forth: the band swells and narrows.', {
  animation: 'ribbon-breathe 6s ease-in-out infinite alternate',
  css: '@keyframes ribbon-breathe { from { --tp-ribbon-width: 0.12; } to { --tp-ribbon-width: 0.45; } }',
});

export const Tightening = story('`--tp-ribbon-twist` back and forth: more half turns wind the band tighter instead of moving it.', {
  wave: 0.02,
  animation: 'ribbon-tighten 8s ease-in-out infinite alternate',
  css: '@keyframes ribbon-tighten { from { --tp-ribbon-twist: 0.4; } to { --tp-ribbon-twist: 3; } }',
});

export const Shimmer = story('`--tp-ribbon-skew` back and forth: the crossing spreads out and gathers again.', {
  animation: 'ribbon-shimmer 5s ease-in-out infinite alternate',
  css: '@keyframes ribbon-shimmer { from { --tp-ribbon-skew: 0; } to { --tp-ribbon-skew: 1.2; } }',
});

export const Flare = story('`--tp-ribbon-taper` back and forth: the end of the band opens like a fan and closes.', {
  animation: 'ribbon-flare 7s ease-in-out infinite alternate',
  css: '@keyframes ribbon-flare { from { --tp-ribbon-taper: 0.4; } to { --tp-ribbon-taper: 2.6; } }',
});

export const Swell = story('`--tp-ribbon-wave` back and forth while the wave travels: calm and rough water.', {
  waves: 2,
  animation: 'ribbon-swell 9s ease-in-out infinite alternate, ribbon-swell-flow 5s linear infinite',
  css: `
    @keyframes ribbon-swell { from { --tp-ribbon-wave: 0; } to { --tp-ribbon-wave: 0.12; } }
    @keyframes ribbon-swell-flow { to { --tp-ribbon-wave-offset: 1; } }
  `,
});

export const Weave = story('`--tp-ribbon-lines` back and forth: strands are added and removed one by one.', {
  animation: 'ribbon-weave 6s ease-in-out infinite alternate',
  css: '@keyframes ribbon-weave { from { --tp-ribbon-lines: 2; } to { --tp-ribbon-lines: 90; } }',
});

export const TurningFaces = story('`--tp-ribbon-shading` back and forth: the back face fades out and comes back.', {
  animation: 'ribbon-faces 4s ease-in-out infinite alternate',
  css: '@keyframes ribbon-faces { from { --tp-ribbon-shading: 0; } to { --tp-ribbon-shading: 1; } }',
});

export const Reveal = story('A one-off entrance: the band grows out of a thin line while its ends fade in. Re-render to replay it.', {
  animation: 'ribbon-reveal 2.5s ease-out both',
  css: `
    @keyframes ribbon-reveal {
      from { --tp-ribbon-width: 0; --tp-ribbon-fade: 0.5; --tp-ribbon-twist-offset: -0.5; }
    }
  `,
});

// Lists

export const ColourCycle = story(
  '`--tp-ribbon-colors` through three keyframes with the colours shifted by one: they flow along the ribbon. Every keyframe has the same number of colours, so they blend smoothly.',
  {
    colors: '#ff6fb5, #b06cff, #4fc3ff',
    animation: 'ribbon-colours 9s linear infinite',
    css: `
      @keyframes ribbon-colours {
        0%, 100% { --tp-ribbon-colors: #ff6fb5, #b06cff, #4fc3ff; }
        33% { --tp-ribbon-colors: #b06cff, #4fc3ff, #ff6fb5; }
        66% { --tp-ribbon-colors: #4fc3ff, #ff6fb5, #b06cff; }
      }
    `,
  }
);

export const Sway = story(
  '`--tp-ribbon-path` between two curves with the same number of points: the ribbon morphs from one to the other.',
  {
    wave: 0,
    animation: 'ribbon-sway 8s ease-in-out infinite alternate',
    css: `
      @keyframes ribbon-sway {
        from { --tp-ribbon-path: 0.05 0.8  0.35 0.7  0.65 0.45  0.98 0.3; }
        to { --tp-ribbon-path: 0.05 0.35  0.35 0.55  0.65 0.7  0.98 0.55; }
      }
    `,
  }
);

export const HoverTransition = story(
  'Plain transitions instead of an animation: hover the ribbon to change its colours, path and twist.',
  {
    className: 'ribbon-hover',
    css: `
      .ribbon-hover {
        transition: --tp-ribbon-colors 0.8s, --tp-ribbon-path 1.2s ease-in-out, --tp-ribbon-twist 1.2s ease-in-out;
      }

      .ribbon-hover:hover {
        --tp-ribbon-colors: #7cf5d0, #4fc3ff, #3a6bff, #8a5cff !important;
        --tp-ribbon-path: 0.05 0.4  0.35 0.5  0.65 0.62  0.98 0.6 !important;
        --tp-ribbon-twist: 2.4 !important;
      }
    `,
  }
);

export const Rainbow = story('Twelve colours: the list has no fixed length.', {
  colors: '#ff4d4d, #ff8c3a, #ffc93c, #d4f53c, #6ee06e, #3cdca0, #3cd4e0, #4fa8ff, #5c6bff, #8a5cff, #c45cff, #ff5cc8',
  lines: 90,
  animation: 'ribbon-rainbow 12s linear infinite',
  css: '@keyframes ribbon-rainbow { to { --tp-ribbon-wave-offset: 1; --tp-ribbon-twist-offset: 1; } }',
});

export const SingleColour = story('One colour is enough: shading and the end fade still give the band depth.', {
  colors: '#7cf5d0',
  animation: 'ribbon-single 16s linear infinite',
  css: '@keyframes ribbon-single { to { --tp-ribbon-twist-offset: 1; } }',
});
