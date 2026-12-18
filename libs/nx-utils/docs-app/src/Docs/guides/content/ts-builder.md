## Build a library
`ts-builder` builds a TypeScript library with Rollup, the way ng-packagr builds an Angular one. One run writes every format a consumer may load: per-file ESM (tree-shakeable imports of `<package>/<subpath>`), a flat ESM bundle, per-file CommonJS for `require()`, optional IIFE and UMD bundles for `<script>` tags, and `.d.ts` plus `.d.cts` declarations.

```json
{
  "targets": {
    "build": {
      "executor": "@telperion/nx-utils:ts-builder",
      "outputs": ["{options.outputPath}"],
      "options": {
        "tsConfigPath": "libs/my-lib/tsconfig.lib.json",
        "outputPath": "dist/libs/my-lib"
      }
    }
  }
}
```

- `entry: "auto"` (the default) builds every `.ts` file under `sourceRoot` (`src`), without `*.spec.ts` and `*.d.ts`, so every module is importable by its own path
- Dependencies stay out of the bundles: `external: "auto"` reads `dependencies`, `peerDependencies` and Node's builtins from the project's `package.json`. `bundleDependencies` inlines some of them anyway, e.g. for a CDN bundle
- Workspace imports through `tsconfig.base.json` paths are inlined (`tsconfigPaths`), so a package does not depend on another one's sources
- The run writes `.build-manifest.json` next to the output: every entry and the files it produced. [`fill-package-json`](/nx-utils/guides/fill-package-json) reads it to write the `exports` map

## Entry points
For a library with a few public entry points, name them: the key is the output path, the value the source file.

```json
{
  "executor": "@telperion/nx-utils:ts-builder",
  "options": {
    "tsConfigPath": "libs/my-lib/tsconfig.lib.json",
    "outputPath": "dist/libs/my-lib",
    "name": "my-lib",
    "entry": {
      "index": "src/index.ts",
      "router/index": "src/router/index.ts",
      "icon/index": "src/icon/index.ts"
    }
  }
}
```

## Formats
`formats` turns outputs on and off: ESM per file and flat, CommonJS per file, and both declaration kinds are on by default; IIFE and UMD are off. `iife.entries` adds one self-contained bundle per entry, at `iife/<entry>.js`, with a global under the root name.

```json
{
  "formats": {
    "esm": { "perFile": true, "flat": true },
    "cjs": { "perFile": true, "flat": false },
    "iife": {
      "name": "MyLib",
      "fileName": "my-lib",
      "entries": {
        "icon/index": {},
        "router/index": { "name": "MyLib.Router" }
      }
    },
    "types": { "dts": true, "dcts": true }
  }
}
```

Minification follows `minify`: only IIFE bundles are minified by default.

## Options
<!-- demo: options-ts-builder -->
