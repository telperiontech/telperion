// Checks cssValues in Chromium, Firefox and WebKit with Playwright, and prints the findings as a table.
//
//   pnpm exec playwright install chromium firefox webkit
//   node libs/dom-utils/browser-checks/css-values/run.mjs [chromium firefox webkit] [--json]
//
// Serves page.ts with Vite (on a port the OS picks, only while it runs), then drives each engine: the
// first values, how a canvas takes them, a theme switch by an attribute on <html>, an emulated
// prefers-color-scheme change, reduced motion, a host that is hidden while the theme changes, and cleanup.
// Exits with 1 when a check that the helper relies on fails.
import { nxViteTsPaths } from '@nx/vite/plugins/nx-tsconfig-paths.plugin';
import { fileURLToPath } from 'node:url';
import * as playwright from 'playwright';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('.', import.meta.url));
const args = process.argv.slice(2);
const engines = args.filter(arg => !arg.startsWith('--'));
const json = args.includes('--json');
const ENGINES = engines.length ? engines : ['chromium', 'firefox', 'webkit'];
const WAIT = 1500;

const server = await createServer({
  root,
  configFile: false,
  logLevel: 'error',
  plugins: [nxViteTsPaths()],
  server: { host: '127.0.0.1', port: 0 },
});

await server.listen();
const url = `http://127.0.0.1:${server.httpServer.address().port}/`;
const results = {};

try {
  for (const engine of ENGINES) results[engine] = await check(engine);
} finally {
  await server.close();
}

const rows = Object.keys(results[ENGINES[0]]);
const required = ['first value resolved', 'canvas takes it', 'attribute theme fires', 'prefers-color-scheme fires', 'reduced motion fires', 'host transition kept', 'hidden host fires when shown', 'no events leak to host', 'probe removed'];
const failed = ENGINES.flatMap(engine => required.filter(row => results[engine][row] === false).map(row => `${engine}: ${row}`));

console.log(json ? JSON.stringify(results, null, 2) : table(rows));
if (failed.length) {
  console.error(`\nFailed: ${failed.join(', ')}`);
  process.exitCode = 1;
}

/** Runs every check in one engine */
async function check(engine) {
  const browser = await playwright[engine].launch();
  const page = await browser.newPage();
  const call = (name, ...input) => page.evaluate(([name, input]) => window.cssValuesCheck[name](...input), [name, input]);
  const count = log => call(log).then(entries => entries.length);
  const last = log => call(log).then(entries => entries.at(-1));
  /** Runs a change and tells whether a new value came, how fast, and whether it matches a fresh read */
  const change = async (run, log = 'log') => {
    const before = await count(log);
    const at = await page.evaluate(() => performance.now());

    await run();
    const fired = await page.waitForFunction(([log, before]) => window.cssValuesCheck[log]().length > before, [log, before], { timeout: WAIT }).then(() => true, () => false);
    const entry = await last(log);

    return { fired, ms: fired ? Math.round(entry.at - at) : null, values: entry.values };
  };

  try {
    await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'no-preference' });
    await page.goto(url);
    await page.waitForFunction(() => window.cssValuesCheck?.log().length > 0, null, { timeout: WAIT * 4 });

    const { values } = await last('log');
    const first = values['--chart-1'];
    const canvas = await call('onCanvas', first);
    const normalized = await call('viaColor', first);
    const normalizedCanvas = await call('onCanvas', normalized);
    const hostTransition = await call('hostTransition');
    const raw = await call('raw');

    const attribute = await change(() => call('setTheme', 'dark'));
    const freshDark = await call('fresh', '--chart-1');
    const brand = await change(() => call('setBrand', 'alt'));

    await call('setBrand', null);
    await call('setTheme', 'auto');
    await page.waitForTimeout(100);
    const toDark = await change(() => page.emulateMedia({ colorScheme: 'dark' }));
    const toLight = await change(() => page.emulateMedia({ colorScheme: 'light' }));

    const hostRuns = await call('hostTransitionRuns');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const hostRunsReduced = await call('hostTransitionRuns');
    const reduced = await change(() => call('setTheme', 'dark'));
    await page.emulateMedia({ reducedMotion: 'no-preference' });

    // The hidden host's last value is the light one it started with: change it while hidden, then show it
    const hiddenWhile = await change(() => call('setBrand', 'alt'), 'hiddenLog');
    const hiddenShown = await change(() => call('showHidden'), 'hiddenLog');
    const hiddenStale = (await last('hiddenLog')).values['--chart-1'] !== (await call('freshHidden', '--chart-1'));
    const leaked = await call('leaked');

    await call('stop');
    await page.waitForTimeout(50);

    return {
      'first --chart-1': first,
      'first --chart-2': values['--chart-2'],
      'unregistered --chart-raw': raw,
      'first value resolved': !/var\(|color-mix\(|light-dark\(/.test(first),
      'canvas fillStyle reads back': canvas.fillStyle,
      'canvas takes it': canvas.fillStyle !== '#123456',
      'canvas pixel': canvas.pixel.join(','),
      'color on an element gives': normalized,
      'same pixel via color': canvas.pixel.join(',') === normalizedCanvas.pixel.join(','),
      'attribute theme fires': attribute.fired,
      'attribute theme ms': attribute.ms,
      'dark --chart-1': attribute.values['--chart-1'],
      'dark value matches fresh read': attribute.values['--chart-1'] === freshDark,
      'brand attribute fires': brand.fired,
      'prefers-color-scheme fires': toDark.fired && toLight.fired,
      'prefers-color-scheme ms': toDark.ms,
      'host transition kept': hostTransition.startsWith('opacity') && hostRuns,
      'page reset stops host transition': !hostRunsReduced,
      'reduced motion fires': reduced.fired,
      'hidden host fires while hidden': hiddenWhile.fired,
      'hidden host fires when shown': hiddenShown.fired,
      'hidden host stale after shown': hiddenStale,
      'no events leak to host': leaked.length === 0,
      'probe removed': (await call('probes')) === 0,
    };
  } finally {
    await browser.close();
  }
}

/** The results as a Markdown table, a row per check and a column per engine */
function table(rows) {
  const cell = value => (value === true ? 'yes' : value === false ? 'no' : value === null ? '—' : `\`${value}\``);

  return [
    `| Check | ${ENGINES.join(' | ')} |`,
    `| --- | ${ENGINES.map(() => '---').join(' | ')} |`,
    ...rows.map(row => `| ${row} | ${ENGINES.map(engine => cell(results[engine][row])).join(' | ')} |`),
  ].join('\n');
}
