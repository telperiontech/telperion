import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { StaticSite } from './static-site';

describe('StaticSite', () => {
  let dir: string;
  let root: string;
  let site: StaticSite;
  const get = async (path: string) => {
    const response = await fetch(site.url(path));

    return { status: response.status, type: response.headers.get('content-type'), body: await response.text() };
  };

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'node-utils-static-site-'));
    root = join(dir, 'browser');
    await mkdir(join(root, 'pricing'), { recursive: true });
    await mkdir(join(root, '404'));
    await mkdir(join(root, 'docs'));
    await writeFile(join(root, 'index.html'), '<h1>Home</h1>');
    await writeFile(join(root, 'pricing', 'index.html'), '<h1>Pricing</h1>');
    await writeFile(join(root, '404', 'index.html'), '<h1>Not found</h1>');
    await writeFile(join(root, 'main.js'), 'console.log(1);');
    await writeFile(join(root, 'icon.SVG'), '<svg/>');
    await writeFile(join(root, 'notes.md'), '# Notes');
    await writeFile(join(root, 'a file.txt'), 'spaced');
    await writeFile(join(dir, 'secret.txt'), 'secret');
    site = await StaticSite.serve(root);
  });

  afterEach(async () => {
    await site.close();
    await rm(dir, { recursive: true, force: true });
  });

  it('should listen on a free port of 127.0.0.1', async () => {
    const other = await StaticSite.serve(root);

    expect(site.origin).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
    expect(other.origin).not.toBe(site.origin);
    expect(site.url('/pricing?x=1')).toBe(`${site.origin}/pricing?x=1`);
    expect(site.url()).toBe(`${site.origin}/`);
    expect(site.root).toBe(root);

    await other.close();
  });

  it('should answer a file, then a folder\'s index.html, ignoring the query', async () => {
    await expect(get('/main.js')).resolves.toEqual({ status: 200, type: 'text/javascript; charset=utf-8', body: 'console.log(1);' });
    await expect(get('/')).resolves.toEqual({ status: 200, type: 'text/html; charset=utf-8', body: '<h1>Home</h1>' });
    await expect(get('/pricing')).resolves.toMatchObject({ status: 200, body: '<h1>Pricing</h1>' });
    await expect(get('/pricing/?ref=a')).resolves.toMatchObject({ status: 200, body: '<h1>Pricing</h1>' });
    await expect(get('/a%20file.txt')).resolves.toMatchObject({ status: 200, body: 'spaced' });
  });

  it('should answer the 404 page with status 404, also for a folder without index.html', async () => {
    await expect(get('/missing')).resolves.toEqual({ status: 404, type: 'text/html; charset=utf-8', body: '<h1>Not found</h1>' });
    await expect(get('/docs')).resolves.toMatchObject({ status: 404, body: '<h1>Not found</h1>' });
  });

  it('should not serve files outside the root', async () => {
    await expect(get('/..%2Fsecret.txt')).resolves.toMatchObject({ status: 404, body: '<h1>Not found</h1>' });
    await expect(get('/%2e%2e/secret.txt')).resolves.toMatchObject({ status: 404 });
  });

  it('should answer 400 to a path that is not valid percent-encoding', async () => {
    await expect(get('/%E0%A4%A')).resolves.toEqual({ status: 400, type: 'text/plain; charset=utf-8', body: 'Bad Request' });
  });

  it('should set content types by extension, in any case, and octet-stream for unknown ones', async () => {
    await expect(get('/icon.SVG')).resolves.toMatchObject({ type: 'image/svg+xml' });
    await expect(get('/notes.md')).resolves.toMatchObject({ type: 'application/octet-stream' });
  });

  it('should take another 404 page and extra content types', async () => {
    const other = await StaticSite.serve(root, { notFound: 'pricing/index.html', types: { '.md': 'text/markdown' } });

    expect(await (await fetch(other.url('/missing'))).text()).toBe('<h1>Pricing</h1>');
    expect((await fetch(other.url('/notes.md'))).headers.get('content-type')).toBe('text/markdown');

    await other.close();
  });

  describe('headers', () => {
    const serving = async <T>(headers: StaticSite.Options['headers'], use: (other: StaticSite) => Promise<T>) => {
      const other = await StaticSite.serve(root, { headers });

      return use(other).finally(() => other.close());
    };
    const echo = (path: string) => ({ 'x-path': encodeURI(path) });

    it('should send fixed headers with every answer, the 404 page included', () =>
      serving({ 'X-Frame-Options': 'DENY' }, async other => {
        const answers = await Promise.all(['/', '/main.js', '/missing'].map(path => fetch(other.url(path))));

        expect(answers.map(({ status, headers }) => [status, headers.get('x-frame-options')])).toEqual([[200, 'DENY'], [200, 'DENY'], [404, 'DENY']]);
      }));

    it.each([
      ['/', '/'],
      ['/pricing', '/pricing'],
      ['/pricing/?ref=a', '/pricing/'],
      ['/pricing/index.html', '/pricing/index.html'],
      ['/a%20file.txt', '/a%20file.txt'],
      ['/missing', '/missing'],
      ['/docs/..%2Fpricing', '/pricing'],
      ['/docs//x', '/docs/x'],
    ])('should ask for the headers of %s with the path %s', (url, path) =>
      serving(echo, async other => expect((await fetch(other.origin + url)).headers.get('x-path')).toBe(path)));

    it('should read a path that starts with two slashes as one', () =>
      serving(echo, async other => {
        const answer = await fetch(`${other.origin}//pricing`);

        expect(answer.headers.get('x-path')).toBe('/pricing');
        expect(await answer.text()).toBe('<h1>Pricing</h1>');
      }));

    it('should let them override content-type in any case, but not content-length', () =>
      serving({ 'Content-Type': 'text/x-custom', 'Content-Length': '3' }, async other => {
        const answer = await fetch(other.url('/main.js'));

        expect(answer.headers.get('content-type')).toBe('text/x-custom');
        expect(await answer.text()).toBe('console.log(1);');
      }));

    it('should answer 400 without asking for headers', () =>
      serving(echo, async other => {
        const answer = await fetch(`${other.origin}/%E0%A4%A`);

        expect(answer.status).toBe(400);
        expect(answer.headers.has('x-path')).toBe(false);
      }));

    it('should answer 500 with the message when the function throws or a header is invalid', async () => {
      await serving(() => { throw new Error('no policy'); }, async other => {
        const answer = await fetch(other.url('/'));

        expect(answer.status).toBe(500);
        expect(await answer.text()).toBe('Error: no policy');
      });
      await serving({ 'not a name': 'x' }, async other => expect((await fetch(other.url('/'))).status).toBe(500));
    });
  });

  it('should answer a plain 404 without a 404 page', async () => {
    await rm(join(root, '404'), { recursive: true });

    await expect(get('/missing')).resolves.toEqual({ status: 404, type: 'text/plain; charset=utf-8', body: 'Not Found' });
  });

  it('should read files on every request', async () => {
    await writeFile(join(root, 'main.js'), 'console.log(2);');

    await expect(get('/main.js')).resolves.toMatchObject({ body: 'console.log(2);' });
  });

  it('should stop listening when it is closed', async () => {
    const other = await StaticSite.serve(root);

    await other.close();

    await expect(fetch(other.url('/'))).rejects.toThrow();
  });
});
