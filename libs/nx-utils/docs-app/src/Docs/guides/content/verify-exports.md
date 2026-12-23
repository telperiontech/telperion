## Check imports against exports
`verify-exports` fails a release that would ship imports its consumers cannot resolve. It scans every `.js`, `.cjs`, `.mjs` and declaration file of the built package for two mistakes:

- A subpath of a workspace package (e.g. `@acme/utils/array`) that the target package does not export. The target's subpaths are its `exports` and `_exports` entries, the entries its [`ts-builder`](/nx-utils/guides/ts-builder) build emits (read from its `entry` option, so it need not be built) and its built `package.json`, when there is one
- In an ESM file, a subpath of another installed package that Node's ESM loader may not resolve in every version a consumer can install: without an `exports` map, Node resolves a subpath only with its extension (`@nestjs/common/constants.js`). The subpath must be an exact key of the package's `exports` or carry its extension; a `./*` pattern alone is not enough

`require()` calls, `.cjs` files and Node builtins are not checked; a package that is not installed at the workspace root is skipped with a warning.

```json
{
  "targets": {
    "publish/verify-exports": {
      "executor": "@telperion/nx-utils:verify-exports",
      "options": {
        "outputPath": "dist/libs/my-lib"
      }
    }
  }
}
```

Run it after [`fill-package-json`](/nx-utils/guides/fill-package-json) in `publish/prepare`. Every workspace package is checked, whatever its scope. A subpath import from the project's own npm scope (or the one `scope` names) also fails when that package is neither in the workspace nor installed.

## Options
<!-- demo: options-verify-exports -->
