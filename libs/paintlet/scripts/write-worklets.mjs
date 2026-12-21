#!/usr/bin/env node
/**
 * Writes the worklet module of every built-in paintlet to
 * `dist/libs/paintlet/worklets/<paint name>.js`, so pages with a strict
 * Content-Security-Policy (no `blob:` scripts) can serve them from their own
 * origin. Each file is exactly what `registerPaintlet` would load from a
 * `blob:` URL: `paintletModuleSource()` of the built class.
 *
 * Run after `nx run paintlet:build`.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

/** Paint name of each built-in paintlet, by its exported class. */
const PAINT_NAMES = {
  CheckPaintlet: 'tp-check',
  LowPolyMeshPaintlet: 'tp-low-poly-mesh',
  PalGradientPaintlet: 'tp-pal-gradient',
  PlexusPaintlet: 'tp-plexus',
  RibbonPaintlet: 'tp-ribbon',
  RainPaintlet: 'tp-rain',
  RipplePaintlet: 'tp-ripple',
};

const dist = resolve(process.argv[2] ?? 'dist/libs/paintlet');
const outDir = join(dist, 'worklets');

const paintlets = await import(pathToFileURL(join(dist, 'index.js')).href);
const { paintletModuleSource } = await import(pathToFileURL(join(dist, 'register/index.js')).href);

const unnamed = Object.keys(paintlets).filter(key => key.endsWith('Paintlet') && !(key in PAINT_NAMES));

if (unnamed.length) {
  console.error(`[paintlet] no paint name for ${unnamed.join(', ')}: add it to PAINT_NAMES in ${import.meta.filename}`);
  process.exit(1);
}

const worklets = Object.entries(PAINT_NAMES).map(([key, name]) => ({ name, source: paintletModuleSource(name, paintlets[key]) }));

// The worklet scope has none of the module's bindings: evaluate each file on
// its own and build an instance, so emit that leaks them fails here.
for (const { name, source } of worklets) {
  try {
    new Function('registerPaint', source)((_, worklet) => new worklet());
  } catch (error) {
    console.error(`[paintlet] the worklet of ${name} is not self-contained:`, error);
    process.exit(1);
  }
}

await mkdir(outDir, { recursive: true });
await Promise.all(worklets.map(({ name, source }) => writeFile(join(outDir, `${name}.js`), source)));

console.log(`[paintlet] wrote ${Object.keys(PAINT_NAMES).length} worklets to ${outDir}`);
