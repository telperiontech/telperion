# @telperion/paintlet

Pre-built CSS Paint API worklets for modern web development.

## Overview

`@telperion/paintlet` provides a collection of ready-to-use CSS Paint API (Houdini) worklets that enable powerful custom painting effects in CSS. These paintlets allow you to create complex visual effects that would be difficult or impossible with standard CSS.

## Features

- 🎨 Pre-built Paint API worklets
- 🚀 Easy to use and integrate
- 📦 Tree-shakeable ES modules
- 🔧 TypeScript support
- 📚 Comprehensive documentation with Storybook examples

## Installation

```bash
npm install @telperion/paintlet
```

or

```bash
pnpm add @telperion/paintlet
```

or

```bash
yarn add @telperion/paintlet
```

## Usage

### Installation & Import

Import the paintlet module to automatically register all worklets:

```typescript
import '@telperion/paintlet';
```

### Using in CSS

Apply the ripple effect using the custom CSS function:

```css
.ripple-effect {
  width: 300px;
  height: 300px;
  background-image: --tp-ripple();
  
  /* Customize with CSS custom properties */
  --tp-ripple-color: #3498db;
  --tp-ripple-density: 5;
  --tp-ripple-wave-width: 2;
}
```

### Available Paintlets

#### Ripple

Creates concentric circular waves radiating from the center.

**Custom Properties:**
- `--tp-ripple-color`: Color of the ripple waves (default: `#3498db`)
- `--tp-ripple-density`: Number of ripple waves (default: `5`)
- `--tp-ripple-wave-width`: Width of each wave line in pixels (default: `2`)

**Example:**

```css
.element {
  background-image: --tp-ripple();
  --tp-ripple-color: #e74c3c;
  --tp-ripple-density: 10;
  --tp-ripple-wave-width: 3;
}
```

#### Rain

Creates an animated rain effect with customizable raindrops.

**Custom Properties:**
- `--tp-rain-color`: Color of the raindrops (default: `#4a90e2`)
- `--tp-rain-density`: Number of raindrops (default: `50`)
- `--tp-rain-angle`: Angle of rain in degrees, 90 is vertical (default: `75`)
- `--tp-rain-min-length`: Minimum length of raindrops in pixels (default: `10`)
- `--tp-rain-max-length`: Maximum length of raindrops in pixels (default: `30`)
- `--tp-rain-min-thickness`: Minimum thickness of raindrops (default: `1`)
- `--tp-rain-max-thickness`: Maximum thickness of raindrops (default: `2`)
- `--tp-rain-frame`: Animation frame from 0 to 1000 (default: `0`)

**Animated Example:**

```css
.rain-effect {
  background-image: --tp-rain();
  animation: --tp-rain-animation(1s);
  --tp-rain-color: #4a90e2;
  --tp-rain-density: 50;
  --tp-rain-angle: 75;
}
```

#### PAL Gradient (Points And Lines)

Creates organic, flowing gradients with multiple colors using a three-layer rendering approach: a conic gradient base, radial gradients at animated points, and linear gradients connecting them.

**Custom Properties:**
- `--tp-pal-gradient-complexity`: Number of points (default: `5`, affects circle sizes inversely)
- `--tp-pal-gradient-seed`: Random seed for generation (default: `0`)
- `--tp-pal-gradient-composite-points`: Blend mode for points (default: `screen`)
- `--tp-pal-gradient-composite-lines`: Blend mode for connecting lines (default: `lighter`)
- `--tp-pal-gradient-frame`: Animation frame from 0 to 100 for circular motion (default: `0`)
- `--tp-pal-gradient-color-1` through `--tp-pal-gradient-color-10`: Individual color variables (default: `none`)

**Usage with Function Arguments:**

Pass colors as function arguments (up to 10 colors supported):

> ⚠️ Function arguments rely on `paint()` argument support, which Chrome still ships behind
> **Experimental Web Platform features** (`chrome://flags`). Without it the arguments are
> ignored and the default colors are used, so prefer the CSS variables below for production.

```css
.pal-gradient {
  background-image: --tp-pal-gradient(#667eea, #764ba2, #f093fb, #4facfe);
  --tp-pal-gradient-complexity: 7;
  --tp-pal-gradient-seed: 42;
}
```

**Usage with CSS Variables (recommended):**

Use CSS custom properties; this works in every browser with the CSS Paint API:

```css
.pal-gradient-vars {
  background-image: --tp-pal-gradient();
  --tp-pal-gradient-color-1: #667eea;
  --tp-pal-gradient-color-2: #764ba2;
  --tp-pal-gradient-color-3: #f093fb;
  --tp-pal-gradient-color-4: #4facfe;
  --tp-pal-gradient-complexity: 7;
  --tp-pal-gradient-seed: 42;
}
```

**Animated Example:**

```css
.animated-pal {
  background-image: --tp-pal-gradient();
  animation: --tp-pal-gradient-animation(10s);
  --tp-pal-gradient-color-1: #ff006e;
  --tp-pal-gradient-color-2: #8338ec;
  --tp-pal-gradient-color-3: #3a86ff;
  --tp-pal-gradient-color-4: #06ffa5;
  --tp-pal-gradient-complexity: 8;
  --tp-pal-gradient-seed: 15;
  --tp-pal-gradient-composite-points: screen;
  --tp-pal-gradient-composite-lines: lighter;
}
```

**Advanced Blend Modes:**

Experiment with different composite operations for unique effects:

```css
.custom-blend {
  background-image: --tp-pal-gradient(#ffd3e1, #c8b6ff, #b8e0ff);
  --tp-pal-gradient-composite-points: lighten;
  --tp-pal-gradient-composite-lines: color-dodge;
}
```

**Animating Colors:**

Create dynamic color transitions by animating the color variables:

```css
.color-morphing {
  background-image: --tp-pal-gradient();
  animation: color-shift 5s infinite alternate;
}

@keyframes color-shift {
  0% {
    --tp-pal-gradient-color-1: #667eea;
    --tp-pal-gradient-color-2: #764ba2;
    --tp-pal-gradient-color-3: #f093fb;
  }
  100% {
    --tp-pal-gradient-color-1: #ff006e;
    --tp-pal-gradient-color-2: #8338ec;
    --tp-pal-gradient-color-3: #3a86ff;
  }
}
```

**Combining Animations:**

Combine point movement with color transitions for mesmerizing effects:

```css
.full-animation {
  background-image: --tp-pal-gradient();
  animation: 
    --tp-pal-gradient-animation(10s),
    color-pulse 8s infinite alternate;
  --tp-pal-gradient-complexity: 8;
}

@keyframes color-pulse {
  0%, 100% {
    --tp-pal-gradient-color-1: #667eea;
    --tp-pal-gradient-color-2: #764ba2;
  }
  50% {
    --tp-pal-gradient-color-1: #ff6b9d;
    --tp-pal-gradient-color-2: #c44569;
  }
}
```

#### Plexus

Drifting dots that bounce off the element edges, joined by lines that fade in as two dots get closer (a "particle network" background).

**Custom Properties:**
- `--tp-plexus-dot-color`: Dot color (default: `#666666`)
- `--tp-plexus-line-color`: Line color (default: `#666666`)
- `--tp-plexus-density`: Area in px² per dot, lower means more dots (default: `10000`)
- `--tp-plexus-dot-size`: Dot diameter in px (default: `3.5`)
- `--tp-plexus-line-width`: Line width in px (default: `1`)
- `--tp-plexus-proximity`: Max distance in px for two dots to be joined (default: `100`)
- `--tp-plexus-max-laps`: Max edge-to-edge round trips per axis per animation cycle (default: `2`)
- `--tp-plexus-seed`: Seed for the dot layout (default: `1`)
- `--tp-plexus-frame`: Animation frame from 0 to 100 (default: `0`)

**Animated Example:**

```css
.hero {
  background-color: #0b1a2e;
  background-image: --tp-plexus();
  animation: --tp-plexus-animation(60s);
  --tp-plexus-dot-color: #eeeeee;
  --tp-plexus-line-color: #eeeeee;
}
```

Each dot makes a whole number of round trips per cycle, so the loop is seamless. The distance travelled scales with the element size, so larger elements need longer durations to keep a calm pace.

## Strict Content-Security-Policy

By default a paintlet's worklet is serialized into a `blob:` URL and loaded with `CSS.paintWorklet.addModule()`. A page whose policy allows scripts only from its own origin (`script-src 'self'`, no `blob:`) blocks that, and the paintlet draws nothing. Serve the worklet files from the page's origin instead:

1. **Ship the worklet files.** The package contains one self-contained ES module per built-in paintlet (no imports), named after its paint name: `worklets/tp-check.js`, `worklets/tp-low-poly-mesh.js`, `worklets/tp-pal-gradient.js`, `worklets/tp-plexus.js`, `worklets/tp-rain.js`, `worklets/tp-ripple.js`. Copy them into a folder your app serves with the package's `tp-paintlet` command, for example in a script that runs before the build:

   ```json
   {
     "scripts": {
       "prebuild": "tp-paintlet copy public/paintlets"
     }
   }
   ```

   `tp-paintlet copy <dir>` creates `<dir>` if missing and overwrites files of the same name, so the copies always match the installed version. It reads the `worklets` folder of the package it belongs to, whatever the working directory. Other files in `<dir>` are left alone (it may hold your own paintlets too), so a worklet that a later version no longer ships stays until you delete it. Give the copies a folder of their own and keep it out of version control.

2. **Declare the folder** in the page's `<head>`. The folder ends with `/` and is resolved against the document's base URL:

   ```html
   <meta name="tp-paintlet-worklets" content="/paintlets/">
   ```

3. **Import the paintlets as usual.** With the meta element on the page, each paintlet loads `<folder><paint name>.js` (e.g. `/paintlets/tp-low-poly-mesh.js`) instead of a `blob:` URL. Its custom properties, `--tp-*()` CSS functions and animations are registered the same way.

   ```ts
   import '@telperion/paintlet/low-poly-mesh';
   ```

**Caching.** The worklet file names carry no content hash: `tp-low-poly-mesh.js` keeps its name from one version to the next. Do not serve the folder as `immutable` or with a long `max-age`; serve it with `Cache-Control: no-cache` (or another policy that revalidates), so an upgrade of the package reaches browsers that loaded the old file.

With the meta element, every paintlet on the page loads from that folder, your own too. For your own paintlets, write the module with `paintletModuleSource()` at build time, or pass its URL to `registerPaintlet` as `moduleUrl`, which takes precedence over the meta element:

```ts
// build script (Node)
import { writeFile } from 'node:fs/promises';
import { paintletModuleSource } from '@telperion/paintlet/register';
import { MyPaintlet } from './my-paintlet';

await writeFile('public/paintlets/my-paintlet.js', paintletModuleSource('my-paintlet', MyPaintlet));
```

```ts
// app
import { registerPaintlet } from '@telperion/paintlet/register';

registerPaintlet({ name: 'my-paintlet', worklet: MyPaintlet, moduleUrl: '/paintlets/my-paintlet.js' });
```

A paint worklet is fetched as a script, so `script-src 'self'` covers it; no `blob:`, `'unsafe-eval'` or `'unsafe-inline'` is needed. Keep the worklet files and the package's JavaScript from the same version, e.g. by copying them from `node_modules` on every build.

### Angular

Angular rejects `assets` inputs outside the project root, so in a workspace whose `node_modules` sits higher up (a monorepo with hoisted dependencies) it cannot read the package's `worklets` folder directly. Copy the files into the project first and list that folder as an asset:

```json
// package.json of the app
{
  "scripts": {
    "prebuild": "tp-paintlet copy src/paintlets"
  }
}
```

```json
// angular.json, projects.<app>.architect.build.options
"assets": [
  { "glob": "*.js", "input": "src/paintlets", "output": "paintlets" }
]
```

```gitignore
# .gitignore
src/paintlets/
```

Run the same copy before `ng serve` and `ng test` if they need the worklets. The meta element stays the same, since the files are served from `/paintlets/`:

```html
<meta name="tp-paintlet-worklets" content="/paintlets/">
```

Where `node_modules` is inside the project, an asset entry can also read the package directly: `{ "glob": "*.js", "input": "node_modules/@telperion/paintlet/worklets", "output": "paintlets" }`. Either way, serve `/paintlets/` without `immutable` caching (see above).

## Browser Support

CSS Paint API is supported in:
- Chrome/Edge 65+
- Opera 52+
- Safari 15.4+

For unsupported browsers, consider using a polyfill or providing fallback styles.

## Development

This library is part of the [Telperion](https://github.com/telperiontech/telperion) monorepo.

## Support this project

If this library helps you, please consider [sponsoring Telperion on GitHub](https://github.com/sponsors/telperiontech).

## License

MIT © [Telperion Technology](https://github.com/telperiontech)
