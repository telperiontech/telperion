import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { prerenderedRoutes } from './prerendered-routes';
import { robotsTxt } from './robots-txt';
import { matchesRoute } from './route-filter';
import { sitemapXml } from './sitemap-xml';
import { writeSitemap } from './write-sitemap';

describe('matchesRoute', () => {
  it('should match exact paths, prefixes and regular expressions', () => {
    expect(matchesRoute('/404', ['/404'])).toBe(true);
    expect(matchesRoute('/4044', ['/404'])).toBe(false);
    expect(matchesRoute('/admin', ['/admin/*'])).toBe(true);
    expect(matchesRoute('/admin/users', ['/admin/*'])).toBe(true);
    expect(matchesRoute('/administrator', ['/admin/*'])).toBe(false);
    expect(matchesRoute('/drafts/a', [/^\/drafts\//])).toBe(true);
    expect(matchesRoute('/pricing', [])).toBe(false);
  });
});

describe('sitemapXml', () => {
  it('should list the routes as absolute URLs, sorted and once each', () => {
    expect(sitemapXml({ origin: 'https://example.com/', routes: ['/pricing', '/', '/pricing', 'blog'] })).toBe(
      [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
        '  <url><loc>https://example.com/</loc></url>',
        '  <url><loc>https://example.com/blog</loc></url>',
        '  <url><loc>https://example.com/pricing</loc></url>',
        '</urlset>',
        '',
      ].join('\n'),
    );
  });

  it('should escape XML and write lastmod', () => {
    const xml = sitemapXml({ origin: 'https://example.com', routes: ['/a&b'], lastmod: new Date('2026-12-04T10:00:00Z') });

    expect(xml).toContain('<url><loc>https://example.com/a&amp;b</loc><lastmod>2026-12-04</lastmod></url>');
    expect(sitemapXml({ origin: 'https://example.com', routes: ['/'], lastmod: '2026-01-01' })).toContain('<lastmod>2026-01-01</lastmod>');
  });
});

describe('robotsTxt', () => {
  it('should allow everything by default', () => {
    expect(robotsTxt()).toBe('User-agent: *\nAllow: /\n');
  });

  it('should write rules and the sitemap', () => {
    expect(robotsTxt({ sitemap: 'https://example.com/sitemap.xml', disallow: ['/admin/'], allow: ['/admin/help'] })).toBe(
      'User-agent: *\nAllow: /admin/help\nDisallow: /admin/\n\nSitemap: https://example.com/sitemap.xml\n',
    );
  });
});

describe('prerenderedRoutes and writeSitemap', () => {
  let distDir: string;

  beforeEach(async () => {
    distDir = await mkdtemp(join(tmpdir(), 'node-utils-sitemap-'));
    await mkdir(join(distDir, 'browser'));
    await writeFile(
      join(distDir, 'prerendered-routes.json'),
      JSON.stringify({ routes: { '/': {}, '/pricing': {}, '/404': {}, '/admin/users': { headers: {} } } }),
    );
  });

  afterEach(async () => {
    await rm(distDir, { recursive: true, force: true });
  });

  it('should read the prerendered routes', async () => {
    await expect(prerenderedRoutes(distDir)).resolves.toEqual(['/', '/pricing', '/404', '/admin/users']);
  });

  it('should reject a file without routes', async () => {
    await writeFile(join(distDir, 'prerendered-routes.json'), '{}');

    await expect(prerenderedRoutes(distDir)).rejects.toThrow('has no "routes" object');
  });

  it('should write sitemap.xml and robots.txt into the browser folder', async () => {
    const written = await writeSitemap({ distDir, origin: 'https://example.com', exclude: ['/404', '/admin/*'], disallow: ['/admin/'] });

    expect(written).toEqual({
      routes: ['/', '/pricing'],
      files: [join(distDir, 'browser', 'sitemap.xml'), join(distDir, 'browser', 'robots.txt')],
    });
    expect(await readFile(join(distDir, 'browser', 'sitemap.xml'), 'utf8')).toContain('<loc>https://example.com/pricing</loc>');
    expect(await readFile(join(distDir, 'browser', 'sitemap.xml'), 'utf8')).not.toContain('404');
    expect(await readFile(join(distDir, 'browser', 'robots.txt'), 'utf8')).toBe(
      'User-agent: *\nDisallow: /admin/\n\nSitemap: https://example.com/sitemap.xml\n',
    );
  });

  it('should skip robots.txt when disallow is false', async () => {
    const written = await writeSitemap({ distDir, origin: 'https://example.com', outDir: distDir, disallow: false });

    expect(written.files).toEqual([join(distDir, 'sitemap.xml')]);
  });
});
