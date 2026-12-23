import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { type INestApplication, Injectable, Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Request } from 'express';

import { createSpaController } from './create-spa-controller';
import type { SpaAssetOptions } from './spa-controller-options';

/** A provider `transform` and `unavailable` receive */
@Injectable()
class ThemeService {
  style(request: Request): string {
    return `<style>:root{--color-primary:${String(request.query['primary'] ?? '#0f766e')}}</style>`;
  }
}

describe('createSpaController', () => {
  let root: string;
  let app: INestApplication | undefined;
  let base: string;
  const WebController = () =>
    createSpaController({
      root,
      paths: ['sign-in', 'account/settings'],
      headers: { 'X-Frame-Options': 'DENY' },
      inject: [ThemeService],
      transform: (html, request, theme: ThemeService) => html.replace('</head>', `${theme.style(request)}</head>`),
      unavailable: (request, theme: ThemeService) => Promise.resolve(`<p>down ${theme.style(request)}</p>`),
    });
  const start = async (controller: ReturnType<typeof createSpaController>) => {
    @Module({ controllers: [controller], providers: [ThemeService] })
    class AppModule {}

    const testing = await Test.createTestingModule({ imports: [AppModule] }).compile();
    const started = testing.createNestApplication({ logger: false });
    started.use(controller.assets());
    await started.listen(0, '127.0.0.1');
    app = started;
    base = await started.getUrl();
  };

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'spa-'));
    await writeFile(join(root, 'index.html'), '<!doctype html><html><head><title>App</title></head><body><app-root></app-root></body></html>');
    await writeFile(join(root, 'main-ABCD1234.js'), 'console.log(1)');
    await writeFile(join(root, 'about.html'), '<p>about</p>');
    await writeFile(join(root, 'icon.svg'), '<svg xmlns="http://www.w3.org/2000/svg"/>');
  });

  afterEach(async () => {
    await app?.close();
    app = undefined;
    await rm(root, { recursive: true, force: true });
  });

  it('answers the pages with the transformed index.html and the page headers', async () => {
    await start(WebController());

    for (const path of ['/sign-in', '/account/settings?primary=%23123456']) {
      const response = await fetch(`${base}${path}`);

      expect(response.status).toBe(200);
      expect(response.headers.get('content-type')).toBe('text/html; charset=utf-8');
      expect(response.headers.get('cache-control')).toBe('no-store');
      expect(response.headers.get('referrer-policy')).toBe('no-referrer');
      expect(response.headers.get('content-security-policy')).toBe(createSpaController.CONTENT_SECURITY_POLICY);
      expect(response.headers.get('x-frame-options')).toBe('DENY');
      expect(await response.text()).toMatch(/<style>:root\{--color-primary:#(0f766e|123456)\}<\/style><\/head>/);
    }
  });

  it('serves hashed assets as immutable for a year, and .html assets with the page headers', async () => {
    await start(WebController());

    const script = await fetch(`${base}/main-ABCD1234.js`);
    expect(script.status).toBe(200);
    expect(script.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
    expect(script.headers.get('content-security-policy')).toBeNull();
    expect(await script.text()).toBe('console.log(1)');

    const html = await fetch(`${base}/about.html`);
    expect(html.headers.get('cache-control')).toBe('no-store');
    expect(html.headers.get('referrer-policy')).toBe('no-referrer');
    expect(html.headers.get('content-security-policy')).toBe(createSpaController.CONTENT_SECURITY_POLICY);
  });

  it('has files without a hash in their name revalidated', async () => {
    await start(WebController());

    const icon = await fetch(`${base}/icon.svg`);
    expect(icon.headers.get('cache-control')).toBe('no-cache');

    const again = await fetch(`${base}/icon.svg`, { headers: { 'If-None-Match': String(icon.headers.get('etag')), 'Cache-Control': 'max-age=0' } });
    expect(again.status).toBe(304);
  });

  it('lets the app decide which files are hashed, by their path in the build', async () => {
    await mkdir(join(root, 'fonts', 'v2'), { recursive: true });
    await writeFile(join(root, 'fonts', 'v2', 'inter.woff2'), 'font');

    const isHashed = vi.fn((file: string) => file.startsWith('fonts/v2/'));
    await start(createSpaController({ root, paths: 'sign-in', isHashed }));

    expect((await fetch(`${base}/fonts/v2/inter.woff2`)).headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
    expect((await fetch(`${base}/main-ABCD1234.js`)).headers.get('cache-control')).toBe('no-cache');
    expect(isHashed.mock.calls).toEqual([['fonts/v2/inter.woff2'], ['main-ABCD1234.js']]);
  });

  it("runs the app's setHeaders last, for every file", async () => {
    const assets: SpaAssetOptions = { setHeaders: (response, path) => void (path.endsWith('.svg') && response.setHeader('Cache-Control', 'max-age=60')) };
    await start(createSpaController({ root, paths: 'sign-in', assets }));

    expect((await fetch(`${base}/icon.svg`)).headers.get('cache-control')).toBe('max-age=60');
    expect((await fetch(`${base}/main-ABCD1234.js`)).headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
  });

  it('never serves index.html for a folder, and leaves other paths to the routes', async () => {
    await start(WebController());

    expect((await fetch(`${base}/`)).status).toBe(404);
    expect((await fetch(`${base}/index.html`)).headers.get('cache-control')).toBe('no-store');
    expect((await fetch(`${base}/missing-ABCD1234.js`)).status).toBe(404);
    expect((await fetch(`${base}/other`)).status).toBe(404);
  });

  it('answers 503 with the unavailable page while the build has no index.html', async () => {
    await start(WebController());
    await rm(join(root, 'index.html'));

    const response = await fetch(`${base}/sign-in`);

    expect(response.status).toBe(503);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.text()).toBe('<p>down <style>:root{--color-primary:#0f766e}</style></p>');
  });

  it('defaults to the page as it is and a plain 503 page, with the policy and asset options given', async () => {
    const policy = "default-src 'none'";
    const controller = createSpaController({ root, paths: '{*path}', contentSecurityPolicy: policy, assets: { maxAge: '1d', immutable: false } });
    await start(controller);

    const page = await fetch(`${base}/any/client/route`);
    expect(await page.text()).toContain('<head><title>App</title></head>');
    expect(page.headers.get('content-security-policy')).toBe(policy);
    expect((await fetch(`${base}/main-ABCD1234.js`)).headers.get('cache-control')).toBe('public, max-age=86400');

    await rm(join(root, 'index.html'));

    const missing = await fetch(`${base}/sign-in`);
    expect(missing.status).toBe(503);
    expect(await missing.text()).toBe(createSpaController.UNAVAILABLE);
  });

  it('declares one constructor parameter per injected provider', () => {
    // Compilers that emit decorator metadata write `[Object]` for the constructor's rest parameter
    expect(Reflect.getMetadata('design:paramtypes', createSpaController({ root, paths: 'sign-in' }))).toEqual([]);
    expect(Reflect.getMetadata('design:paramtypes', WebController())).toHaveLength(1);
  });

  it('applies the given decorators to the controller', async () => {
    const marks: unknown[] = [];
    const controller = createSpaController({ root, paths: 'sign-in', decorators: [target => void marks.push(target)] });

    expect(marks).toEqual([controller]);
  });
});
