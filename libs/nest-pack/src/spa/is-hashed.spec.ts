import { createSpaController } from './create-spa-controller';

describe('createSpaController.isHashed', () => {
  it.each([
    // Angular, esbuild
    'chunk-GST6CRB7.js',
    'chunk-GSTACRBX.js',
    'styles-5INURTSO.css',
    'main-GST6CRB7.js.map',
    'media/inter-latin-wght-normal-ABCDEFGH.woff2',
    // Vite, Rollup
    'assets/index-BkX3_a9Z.js',
    'assets/index-Bk-3_a9Z.css',
    'assets/index-C_-dK2lq.js',
    // webpack
    'main.8d3f1a2b.js',
    'main.8d3f1a2b.chunk.css.map',
    'main.0123456789abcdef.js',
    'static/media/logo.6ce24c58023cc2f8fd88.svg',
    '6ce24c58023cc2f8fd88.png',
  ])('recognises %s', file => {
    expect(createSpaController.isHashed(file)).toBe(true);
  });

  it.each([
    'icon.svg',
    'main.js',
    'styles.css',
    'polyfills.js',
    'paintlets/ripple.js',
    'manifest.webmanifest',
    'inter-latin-wght-normal.woff2',
    'media-GST6CRB7/icon.svg',
    'about-my-image.png',
    'code-fallback.js',
    'code-version2.js',
    'logo-DarkMode.svg',
    'logo-Big-Logo.svg',
    'noto-CJK-Bold.ttf',
    'inter-Medium24.woff2',
    'print-A4-Paper.pdf',
    'shot-1280x720.png',
    'report-20241231.pdf',
    'report.20241231.pdf',
    'app.feedface.js',
  ])('does not take %s for hashed', file => {
    expect(createSpaController.isHashed(file)).toBe(false);
  });
});
