// Drives a ChromeSession for chrome-session.spec.ts, run in a child process: puppeteer-core is an ES module, which
// Jest's module sandbox cannot load. Sends what it saw, as { <step>: <result> }.
require('@swc-node/register');
const { createServer } = require('node:http');
const { readdirSync, readFileSync } = require('node:fs');
const { ChromeSession } = require('./chrome-session.ts');

const output = process.argv[2];
const PAGES = {
  '/clean': '<title>Clean</title>',
  // An event stream that stays open, and a slow request
  '/stream': `<script>new EventSource('/events'); fetch('/slow').then(answer => answer.text()).then(text => { document.title = text; });</script>`,
  '/hanging': `<script>fetch('/never');</script>`,
  '/broken': `<script>console.error('broken'); fetch('/missing'); fetch('/me'); setTimeout(() => { throw new Error('boom'); });</script>`,
  '/download': `<a download="items.csv" href="data:text/csv,a,b">save</a>`,
};
const ANSWERS = {
  '/events': response => response.writeHead(200, { 'content-type': 'text/event-stream' }).write(':\n\n'),
  '/slow': response => setTimeout(() => response.end('Loaded'), 700),
  '/never': () => undefined,
  '/me': response => response.writeHead(401).end(),
};
const server = createServer(({ url }, response) =>
  url in PAGES
    ? response.writeHead(200, { 'content-type': 'text/html' }).end(`<!doctype html>${PAGES[url]}`)
    : (ANSWERS[url] ?? (() => response.writeHead(404).end()))(response),
);

async function run() {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  // The hooks of a test framework, called by hand
  const before = [];
  const after = [];
  const each = [];
  const failed = [];
  const chrome = ChromeSession.use({
    hooks: { beforeAll: work => before.push(work), afterAll: work => after.push(work), beforeEach: work => each.push(work) },
    output,
    ignore: ({ status }) => status === 401,
    args: ['--accept-lang=tr'],
  });
  const result = {};

  try {
    chrome();
  } catch (error) {
    result.early = error.message;
  }

  await before[0]();
  each[0]({ task: { name: 'opens: the page / çalışır' }, onTestFailed: work => failed.push(work) });

  await chrome().goto(`${origin}/clean`);
  result.clean = { title: await chrome().page.title(), problems: [...chrome().problems], language: await chrome().page.evaluate(() => navigator.language) };

  await chrome().goto(`${origin}/stream`);
  result.stream = await chrome().page.title();

  await chrome().page.goto(`${origin}/hanging`, { waitUntil: 'domcontentloaded' });
  result.hanging = await chrome().settled(800).catch(error => error.message.replace(origin, ''));

  // The request of the page before no longer counts
  await chrome().goto(`${origin}/broken`);
  result.broken = chrome().problems.map(problem => problem.replace(origin, '')).sort();
  await failed[0]();
  const [text, picture] = [/\.txt$/, /\.png$/].map(ending => readdirSync(output).find(name => ending.test(name)));
  result.report = { name: text.replace(/^\S+ /, ''), text: readFileSync(`${output}/${text}`, 'utf8').replaceAll(origin, ''), picture: readFileSync(`${output}/${picture}`).subarray(1, 4).toString() };

  await chrome().goto(`${origin}/download`);
  await chrome().page.click('a');
  const saved = await chrome().downloaded('.csv');
  result.download = readFileSync(saved, 'utf8');
  result.noDownload = await chrome().downloaded('.pdf', 200).catch(error => error.message);
  await chrome().reload();

  await after[0]();
  result.deleted = await new Promise(resolve => require('node:fs').access(saved, error => resolve(error?.code)));

  return result;
}

run().then(
  result => process.send({ result }, () => process.exit(0)),
  error => process.send({ error: error.stack }, () => process.exit(1)),
);
