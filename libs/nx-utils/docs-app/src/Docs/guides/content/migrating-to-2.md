## The package
nx-utils was published as `@thalesrc/nx-utils` before. Replace the dependency, and the `@thalesrc/nx-utils:` prefix of every executor in your `project.json` files:

```sh
pnpm remove @thalesrc/nx-utils
pnpm add -D @telperion/nx-utils
```

## What changes in 2.0
1.x had two generations of its builders side by side: a gulp-based `ts-builder` and `fill-package-json`, and their successors `ts-builder-v2` and `fill-package-json-v2`. 2.0 keeps only the successors, under the plain names:

| 1.x | 2.0 |
| --- | --- |
| `ts-builder-v2` | `ts-builder` |
| `fill-package-json-v2` | `fill-package-json` |
| `ts-builder` (gulp) | removed: use `ts-builder` |
| `fill-package-json` (1.x) | removed: use `fill-package-json` |

`copy`, `run-parallel`, `watch`, `platform-runner`, `run-for-each`, `verify-exports`, `verify-file-names` and `gzip-budget` keep their names and options.

## From ts-builder-v2 and fill-package-json-v2
Rename the executors; the options are the same.

```json
{
  "build": {
    "executor": "@telperion/nx-utils:ts-builder",
    "options": { "tsConfigPath": "libs/my-lib/tsconfig.lib.json", "outputPath": "dist/libs/my-lib" }
  },
  "publish/prepare/fill-package-json": {
    "executor": "@telperion/nx-utils:fill-package-json",
    "options": { "outputPath": "dist/libs/my-lib" }
  }
}
```

## From the gulp ts-builder
The gulp builder compiled a list of `files` with one tsconfig. [`ts-builder`](/nx-utils/guides/ts-builder) bundles with Rollup and writes several formats at once:

- `files` is gone. `entry: "auto"` (the default) builds every `.ts` file under `sourceRoot` without specs and declarations, which is what the old default (`src/**/*.ts`, `!src/**/*.spec.ts`) did; a list or a `name → path` map of `entry` names fewer
- `tsConfigPath` defaults to `tsconfig.lib.json` instead of `tsconfig.json`; it is still project-relative with `./` or `../` and workspace-relative otherwise
- The output holds ESM (`.js`) and CommonJS (`.cjs`) per file, a flat ESM bundle and `.d.ts` plus `.d.cts` types; turn formats off in `formats`
- Dependencies and peer dependencies stay external, and imports of other workspace libraries are inlined (`tsconfigPaths`)
- A `.build-manifest.json` lists what was built, for `fill-package-json`

```json
{
  "build": {
    "executor": "@telperion/nx-utils:ts-builder",
    "outputs": ["{options.outputPath}"],
    "options": {
      "tsConfigPath": "libs/my-lib/tsconfig.lib.json",
      "outputPath": "dist/libs/my-lib"
    }
  }
}
```

## From the 1.x fill-package-json
[`fill-package-json`](/nx-utils/guides/fill-package-json) writes the exports map from the build manifest by default:

- `populateExports` defaults to `"auto"` instead of `false`: the manifest of `ts-builder` when there is one, else the `_exports` entries. Set `false` to keep the old behaviour of leaving `exports` alone
- `populateExports.exportsTemplateProperty` is now `entriesTemplateProperty` (still `_exports` by default)
- The `import` template is `<path>.js` instead of `<path>.mjs`, matching ts-builder's output; `require` types get their own `.d.cts` entry (`dcts`)
- New: `sideEffects`, `topLevelFields` (`main`, `module` and `types` from the `.` export), `cdn` (`unpkg`, `jsdelivr`) and the `browser` and `script` conditions
- It fails when an `_exports` entry is missing from the written map, or an export points at a file that is not in the output

## Check the release
Add [`verify-exports`](/nx-utils/guides/verify-exports) and [`verify-file-names`](/nx-utils/guides/verify-file-names) after `fill-package-json` in `publish/prepare`: they catch the imports and file names a new build layout can break, before the package reaches npm.
