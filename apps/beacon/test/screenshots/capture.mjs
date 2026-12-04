// Captures the README screenshots from a Beacon on the demo catalog (run.sh
// starts it): starts the design-system recipe through the admin API, logs in
// and saves one PNG per screen into OUT.
//
// Env: BASE (the admin listener), PASSWORD, OUT.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';

const { BASE, PASSWORD, OUT } = process.env;
const auth = { Authorization: `Basic ${Buffer.from(`admin:${PASSWORD}`).toString('base64')}`, 'Content-Type': 'application/json' };
const post = (path, body) => fetch(`${BASE}/api/${path}`, { method: 'POST', headers: auth, body: JSON.stringify(body) }).then((r) => r.json());
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const recipe = { recipe: 'design-system' };
const { fingerprint } = await post('actions/preview', recipe);
const { run } = await post('actions', { ...recipe, confirm: { fingerprint } });

// Let the run fire its first steps
await pause(15_000);

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2, colorScheme: 'dark' });
const shot = async (file, clip) => {
	await pause(1_000);
	await page.screenshot({ path: join(OUT, file), ...(clip ? { fullPage: true, clip } : {}) });
	console.log(`  ${file}`);
};

mkdirSync(OUT, { recursive: true });
await page.goto(`${BASE}/login`);
await page.getByLabel('Admin password').fill(PASSWORD);
await page.getByLabel('Admin password').press('Enter');
await page.waitForURL(`${BASE}/`);

await page.getByRole('heading', { name: 'Packages' }).waitFor();
await shot('overview.png');

await page.goto(`${BASE}/packages/billing-api`);
await page.getByText('minor', { exact: true }).click();
await page.getByLabel('coolify-main').check();
await page.getByText('Preview release').click();
await page.getByText(/^Preview: release billing-api/).waitFor();
await shot('release-preview.png', { x: 0, y: 0, width: 1280, height: 1180 });

await page.goto(`${BASE}/runs/${run}`);
await page.getByRole('heading', { name: /design-system/ }).waitFor();
await shot('run.png');

await browser.close();
