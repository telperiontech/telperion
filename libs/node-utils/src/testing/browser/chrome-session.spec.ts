import { fork } from 'node:child_process';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const chromes = [process.env['CHROME_PATH'], 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/opt/google/chrome/chrome'];
const withChrome = chromes.some(path => path && existsSync(path)) ? describe : describe.skip;

withChrome('ChromeSession, in the installed Chrome', () => {
  let output: string;
  let seen: Record<string, unknown>;

  beforeAll(async () => {
    output = await mkdtemp(join(tmpdir(), 'chrome-session-spec-'));

    const [message] = (await once(fork(join(__dirname, 'chrome-session.child.cjs'), [output]), 'message')) as [{ result: Record<string, unknown>; error?: string }];

    if (message.error) {
      throw new Error(message.error);
    }

    seen = message.result;
  }, 60_000);

  afterAll(() => rm(output, { recursive: true, force: true }));

  it('should say so when it is used before it runs', () => {
    expect(seen['early']).toBe('Chrome is not running: ChromeSession.use() starts it in beforeAll');
  });

  it('should open a page without problems, with the given switches', () => {
    expect(seen['clean']).toEqual({ title: 'Clean', problems: [], language: 'tr' });
  });

  it('should wait for answers, not for the end of an open stream', () => {
    expect(seen['stream']).toBe('Loaded');
  });

  it('should tell which request keeps the page from settling', () => {
    expect(seen['hanging']).toBe('The page did not settle in 800 ms. Waiting for: GET /never');
  });

  it('should record what goes wrong, except what the product expects', () => {
    expect(seen['broken']).toEqual(['console: broken', 'response: 404 /missing', 'script: Error: boom']);
  });

  it('should save the page and its problems for a failed test', () => {
    expect(seen['report']).toEqual({
      name: 'opens-the-page-çalışır.txt',
      text: expect.stringMatching(/^url: \/broken\n(.+\n){3}$/),
      picture: 'PNG',
    });
  });

  it('should wait for a saved file, and delete it with the session', () => {
    expect(seen['download']).toBe('a,b');
    expect(seen['noDownload']).toBe('No file that ends with .pdf was saved in 200 ms');
    expect(seen['deleted']).toBe('ENOENT');
  });
});
