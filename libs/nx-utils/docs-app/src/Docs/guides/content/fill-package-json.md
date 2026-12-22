## Write the published package.json
`fill-package-json` turns the project's `package.json` into the one that is published: it sets the version, writes the `exports` map, `sideEffects`, the top-level `main`, `module` and `types` fields and, for a CDN bundle, `unpkg` and `jsdelivr`. Run it after the build, in `publish/prepare`.

```json
{
  "targets": {
    "publish/prepare/fill-package-json": {
      "executor": "@telperion/nx-utils:fill-package-json",
      "options": {
        "outputPath": "dist/libs/my-lib",
        "packageVersion": "1.4.0"
      }
    }
  }
}
```

- `packageVersion` defaults to the `PACKAGE_VERSION` environment variable, which a release workflow sets from the tag; without it the project's own version stays
- `populateExports: "auto"` (the default) reads the build manifest of [`ts-builder`](/nx-utils/guides/ts-builder) when there is one, and otherwise the entries listed in the project's `_exports` property, with the `templates` for their file names. `false` or `"skip"` leave `exports` as it is
- Conditions are always written in the order Node and bundlers expect (`types`, `import`, `require`, `browser`, `node`, `script`, `default`), with `.d.cts` types for `require`; the executor fails on a map that breaks it
- It fails when an `_exports` entry is missing from the written map, or an export points at a file that is not in the output, so `_exports` is a contract [`verify-exports`](/nx-utils/guides/verify-exports) can rely on

## Side effects and CDN fields
Bundlers drop modules they think have no side effects. Name the ones that do (polyfills, custom element definitions, CSS):

```json
{
  "executor": "@telperion/nx-utils:fill-package-json",
  "options": {
    "outputPath": "dist/libs/my-elements",
    "cdn": "iife/my-elements.js",
    "sideEffects": ["*/index.js", "**/*-element.js", "**/*.css"],
    "populateExports": {
      "exports": ["types", "import", "require", "node", "script", "default"]
    }
  }
}
```

Without `sideEffects` the project's own value is kept, and `false` is written when it has none.

## Options
<!-- demo: options-fill-package-json -->
