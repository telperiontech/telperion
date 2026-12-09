/**
 * #### Fetch Bundling
 *
 * What a bundler needs to put a Nest app on a fetch runtime without Node built-ins, such as a browser's Service
 * Worker (Deno, Bun and Cloudflare Workers with `nodejs_compat` have the built-ins and need none of this):
 *
 * - `nodeShims`: the Node built-ins `@nestjs/core` and `@nestjs/common` import, each with the module of this entry
 *   point that stands in for it. Alias both `name` and `node:name` (webpack reads the `node:` scheme before
 *   aliases, so strip it first, e.g. with a `NormalModuleReplacementPlugin`).
 * - `optionalPackages`: packages Nest loads with `import()` only when an app uses them (Express, microservices,
 *   websockets, `ValidationPipe`, file validators, `JwtService`) and Node's `repl`. Leave out the ones the app does
 *   not use (webpack: alias them to `false`). class-validator imports `libphonenumber-js` (about 206 KB minified) for
 *   `IsPhoneNumber` alone: an app that does not use it can leave it out too.
 * - `nodeGlobals`: Node's globals Nest reads (`Buffer`, which `ValidationPipe` references), each as the module and
 *   export that stands in for it, in the shape of webpack's `ProvidePlugin`.
 *
 * A Service Worker is also one file: it may not `import()` other chunks, so bundle dynamic imports eagerly (webpack:
 * `module.parser.javascript.dynamicImportMode: 'eager'`) and share no chunks with the page. Nest's dependency
 * injection needs decorator metadata (`emitDecoratorMetadata`, or SWC's `decoratorMetadata`) and `reflect-metadata`
 * imported first. webpack warns "Critical dependency: the request of a dependency is an expression" for Nest's loaders
 * of optional packages; these are expected (the packages an app uses are bundled eagerly) and can be ignored.
 *
 * * * *
 * Example, webpack:
 * ```typescript
 * import { FetchBundling } from '@telperion/nest-pack/fetch/node';
 * import { NormalModuleReplacementPlugin, ProvidePlugin } from 'webpack';
 *
 * config.plugins.push(
 *   new NormalModuleReplacementPlugin(/^node:/, resource => (resource.request = resource.request.slice(5))),
 *   new ProvidePlugin(FetchBundling.nodeGlobals),
 * );
 * config.resolve.alias = {
 *   ...FetchBundling.nodeShims,
 *   ...Object.fromEntries(FetchBundling.optionalPackages.map(name => [name, false])),
 * };
 * ```
 */
export class FetchBundling {
  /** The Node built-ins Nest imports, and the modules that stand in for them */
  static readonly nodeShims: Readonly<Record<string, string>> = {
    async_hooks: '@telperion/nest-pack/fetch/node/async-hooks',
    crypto: '@telperion/nest-pack/fetch/node/crypto',
    http: '@telperion/nest-pack/fetch/node/http',
    module: '@telperion/nest-pack/fetch/node/module',
    os: '@telperion/nest-pack/fetch/node/os',
    perf_hooks: '@telperion/nest-pack/fetch/node/perf-hooks',
    stream: '@telperion/nest-pack/fetch/node/stream',
    tls: '@telperion/nest-pack/fetch/node/tls',
    util: '@telperion/nest-pack/fetch/node/util',
  };

  /** Node's globals Nest reads, each as `[module, export]` of its stand-in (webpack's `ProvidePlugin` shape) */
  static readonly nodeGlobals: Readonly<Record<string, [module: string, name: string]>> = {
    Buffer: ['@telperion/nest-pack/fetch/node/buffer', 'Buffer'],
  };

  /** Packages Nest loads only when used, and Node's `repl` (exported from `@nestjs/core`'s root) */
  static readonly optionalPackages: readonly string[] = [
    '@nestjs/platform-express',
    '@nestjs/microservices',
    '@nestjs/websockets',
    '@nestjs/jwt',
    'class-validator',
    'class-transformer',
    'file-type',
    'repl',
  ];
}
