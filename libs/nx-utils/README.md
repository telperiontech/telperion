# @telperion/nx-utils

[![npm version](https://img.shields.io/npm/v/@telperion/nx-utils.svg)](https://www.npmjs.com/package/@telperion/nx-utils)
[![npm downloads](https://img.shields.io/npm/dm/@telperion/nx-utils.svg)](https://www.npmjs.com/package/@telperion/nx-utils)
[![license](https://img.shields.io/npm/l/@telperion/nx-utils.svg)](https://github.com/telperiontech/telperion/blob/main/libs/nx-utils/LICENSE)

> Formerly published as `@thalesrc/nx-utils`. Replace the dependency and the `@thalesrc/nx-utils:` executor prefixes in `project.json` files: the executors and their options are the same.

> **2.0 breaking:** the `-v2` executor names are gone. `ts-builder` is now the Rollup-based builder that was `ts-builder-v2`, and `fill-package-json` is the former `fill-package-json-v2`. The old gulp-based `ts-builder` and the v1 `fill-package-json` were removed. To upgrade, rename `@telperion/nx-utils:ts-builder-v2` to `@telperion/nx-utils:ts-builder` and `@telperion/nx-utils:fill-package-json-v2` to `@telperion/nx-utils:fill-package-json` in your `project.json` files; the options are the same. `typescript` is now a peer dependency.

Build and publish TypeScript libraries with Nx: a Rollup library builder, a `package.json` writer with a correct `exports` map, publish targets inferred for every library, and checks that catch a broken package before it reaches npm. Small task executors (`copy`, `run-parallel`, `watch`, …) come with it.

Works with Nx 22, 23 and 24.

**Documentation:** [open-source.telperion.tr/nx-utils](https://open-source.telperion.tr/nx-utils): guides and the reference of every executor.

## Installation

```bash
npm install -D @telperion/nx-utils
```

```bash
yarn add -D @telperion/nx-utils
```

```bash
pnpm add -D @telperion/nx-utils
```

## Executors

### 📦 Copy

Copy files with advanced features like content replacement, image resizing, and glob pattern support.

**Usage:**

```json
{
  "targets": {
    "copy-assets": {
      "executor": "@telperion/nx-utils:copy",
      "options": {
        "input": "src/assets/**/*",
        "output": "dist/assets",
        "watch": false
      }
    }
  }
}
```

**Options:**

- `input` (required): File glob pattern, input object, or array of patterns/objects
  - Simple string: `"src/assets/**/*"`
  - Object with options:
    - `path`: File glob pattern
    - `output`: Custom output path for this input
    - `replace`: Replace text in the file. Keys are regular expressions (`"/v\\d+/g"`, or a plain pattern that replaces the first match); values may reference environment variables with `#{ENV_VAR}`
    - `resize`: Resize images: a number (square), `[width, height]`, or an object of `"<width>x<height>"` sizes and output names, where `{name}` and `{ext}` stand for the source's name and extension (`logo.min.png` → `{name}` = `logo.min`, `{ext}` = `png`)
- `output`: Base output directory, used by inputs without their own `output`
- `watch`: Keep copying when a source changes (default: `false`)

**Behavior:**

- Paths that start with `.` or `/` are read from the project root, other paths from the workspace root. A glob that matches a directory copies it recursively.
- `#{ENV_VAR}` reads `process.env`, overridden by the workspace's `.env`, overridden by the project's `.env`. `process.env` itself is not changed. A referenced variable that is not set fails the executor instead of writing `undefined`.
- A source is copied as a directory, with `replace` (text), with `resize` (images), or as it is, in that order of precedence.
- The executor fails (`success: false`) when a file can't be read, written or resized.
- In watch mode the sources are watched with chokidar, so saves that rename a temporary file over the original are seen. A failed copy is logged and watching goes on. Ctrl+C ends the executor.

**Example with advanced features:**

```json
{
  "executor": "@telperion/nx-utils:copy",
  "options": {
    "input": [
      {
        "path": "src/config.json",
        "output": "dist",
        "replace": {
          "VERSION": "1.0.0",
          "BUILD_DATE": "#{BUILD_DATE_ENV}"
        }
      },
      {
        "path": "src/icon.png",
        "output": "dist/icons",
        "resize": {
          "20x20": "{name}-20x20.{ext}",
          "40x40": "{name}-40x40.{ext}",
          "128x128": "{name}-128x128.{ext}"
        }
      }
    ],
    "output": "dist"
  }
}
```

---

### 📝 Fill Package JSON

Write the publishable `package.json` into the build output: `*` versions resolved from the workspace `package.json`, shared metadata inherited from it, an `exports` map in spec order (types first, default last), `sideEffects`, top-level fallback fields and CDN fields. It reads the `.build-manifest.json` that `ts-builder` writes, so the exports point at the files that were actually built.

**Usage:**

```json
{
  "targets": {
    "publish/prepare/fill-package-json": {
      "executor": "@telperion/nx-utils:fill-package-json",
      "options": {
        "outputPath": "dist/libs/my-lib",
        "populateExports": {}
      }
    }
  }
}
```

Give the version when you publish: in the `PACKAGE_VERSION` environment variable, or as `--packageVersion=1.2.3`.

**Options:**

- `outputPath` (required): Folder to write `package.json` to (workspace-relative or absolute). The build output must already be there.
- `packageVersion`: Version to set. Default: the `PACKAGE_VERSION` environment variable, else the project's `version`.
- `sideEffects`: Value of the `sideEffects` field. Default: the project's value, else `false`.
- `topLevelFields` (default `true`): Add `main`, `module`, `types` and `typings` from the `.` export when the project does not set them.
- `cdn`: A path (relative to `outputPath`) for `unpkg` and `jsdelivr`, or `{ unpkg?, jsdelivr?, browser? }`.
- `populateExports`: How to build `exports`.
  - `'auto'`, `{}` or left out: from the build manifest when there is one, else from templates.
  - `'skip'` or `false`: keep the project's `exports` as it is.
  - An object:
    - `source`: `'auto'` (default), `'manifest'` (fail without a manifest) or `'exports'` (always templates).
    - `manifestFile`: Manifest file name in `outputPath` (default `'.build-manifest.json'`).
    - `exports`: Conditions to emit, any of `types`, `import`, `require`, `browser`, `node`, `script`, `default` (default `['types', 'import', 'require', 'node', 'default']`). They are always written in spec order.
    - `entries`: Subpaths besides `.` (a trailing `/` means a barrel folder). Default: the `entriesTemplateProperty` list of the project `package.json`.
    - `entriesTemplateProperty` (default `'_exports'`): Property that lists the subpaths; it is removed from the output.
    - `barrelFileName` (default `'index'`): Barrel file name of `.` and of folder entries.
    - `useFesm` (default `false`): Point the root `import` condition at the flat ESM bundle (`fesm/<name>.mjs`).
    - `dcts` (default `true`): Write `types` as `{ import: .d.ts, require: .d.cts }` (template flow).
    - `templates`: Path templates per condition for the template flow (`<path>` is replaced), e.g. `{ "script": "iife/<path>.js" }`.

Hand-written `exports` entries in the project `package.json` win over generated ones.

The executor fails instead of writing a broken package when:

- a conditions object is in an order that resolvers would read wrong,
- a declared subpath (`entries` / `_exports`) has no `exports` entry,
- an `exports` target is missing from the output folder.

---

### 🔄 Run Parallel

Execute multiple commands in parallel with sequential readiness control.

**Usage:**

```json
{
  "targets": {
    "dev": {
      "executor": "@telperion/nx-utils:run-parallel",
      "options": {
        "commands": [
          {
            "command": "nx serve api",
            "readyWhen": "ready on",
            "stopWhenReady": false
          },
          "nx serve web"
        ]
      }
    }
  }
}
```

**Options:**

- `commands` (required): Array of commands (string or object)
  - Simple string: `"npm run build"`
  - Object:
    - `command`: Command or array of commands to run
    - `cwd`: Working directory for the command
    - `readyWhen`: String(s) to look for in the command's stdout or stderr to determine readiness
    - `stopWhenReady`: Stop the process (and the processes it started) when it is ready
- `cwd`: Default working directory for commands without their own `cwd`
- `aliases`: Key-value pairs to replace in commands (every `<<key>>` is replaced)

**Behavior:**

- The entries of `commands` start one after another. The command lines of one entry start at the same time, and the next entry starts once **all** of them are ready. A command without `readyWhen` is ready as soon as it starts.
- Each command line goes to the shell as it is, so quoted arguments work.
- Output is logged once, behind a colored `[project:target]` prefix: stdout on `console.log`, stderr on `console.error`.
- When the last entry has `readyWhen`, the executor succeeds once it is ready and stops the commands still running. Otherwise it waits until every command has exited.
- The executor fails when a command exits with a non-zero code, or exits before it is ready; the other commands are stopped then.
- Ctrl+C stops every command, including the processes they started.

**Example with aliases:**

```json
{
  "executor": "@telperion/nx-utils:run-parallel",
  "options": {
    "commands": [
      "nx serve <<app>>",
      "nx test <<app>> --watch"
    ],
    "aliases": {
      "app": "my-app"
    }
  }
}
```

---

### 🔨 TypeScript Builder

Rollup-based builder for TypeScript libraries. One type check of the whole project, then the selected outputs: per-file ESM and CJS (one output file per source module, so deep imports and side-effect modules work), flat ESM/CJS bundles, IIFE/UMD script bundles and `.d.ts`/`.d.cts` declarations. It writes a `.build-manifest.json` that `fill-package-json` reads.

**Usage:**

```json
{
  "targets": {
    "build": {
      "executor": "@telperion/nx-utils:ts-builder",
      "outputs": ["{options.outputPath}"],
      "options": {
        "tsConfigPath": "libs/my-lib/tsconfig.lib.json",
        "outputPath": "dist/libs/my-lib",
        "formats": {
          "esm": { "perFile": true, "flat": true },
          "cjs": { "perFile": true, "flat": false },
          "types": { "dts": true, "dcts": true }
        }
      }
    }
  }
}
```

**Options:**

- `tsConfigPath` (default `'tsconfig.lib.json'`): Paths starting with `./` or `../` are relative to the project root, other relative paths to the workspace root.
- `outputPath` (default `'dist/<projectRoot>'`): Output folder, workspace-relative or absolute.
- `entry` (default `'auto'`): `'auto'` makes every `.ts`/`.tsx` file under `sourceRoot` an entry (except `*.spec`, `*.test`, `*.stories` and `.d.ts`). A path or a list of paths names each entry after its file; a `{ name: path }` map names them yourself. Entry names become the manifest entries and so the export subpaths.
- `sourceRoot` (default `'src'`): Folder `'auto'` scans, relative to the project root.
- `name`: File name of the flat bundles (`fesm/<name>.mjs`, `<name>.cjs`, `iife/<name>.js`). Default: the project name.
- `formats`: Which outputs to build. `true` keeps a format's defaults, `false` turns it off.
  - `esm` (default `{ "perFile": true, "flat": true }`): Per-file `.js` files and the flat `fesm/<name>.mjs`.
  - `cjs` (default `{ "perFile": true, "flat": false }`): Per-file `.cjs` files and the flat `<name>.cjs`.
  - `types` (default `{ "dts": true, "dcts": true }`): `.d.ts` and `.d.cts` declarations.
  - `iife` / `umd` (off by default): Script bundles of the primary entry and of more entries:
    - `name`: Global variable of the root bundle; without it only `entries` are built.
    - `fileName`: Root bundle file name without extension (default: `name` option).
    - `minify`: Minify (default: `minify` option).
    - `globals`: External module → global variable. Only these modules stay external; everything else is bundled.
    - `entries`: `{ "<entry>": { name?, fileName?, minify?, globals? } }`. An entry without `name` gets `<RootName>.<PascalEntry>`, e.g. `drag-drop/index` → `Lib.DragDrop`. Each is written to `<format>/<fileName>.js`.
- `external` (default `'auto'`): Modules left as imports. `'auto'` takes the project's `dependencies`, `peerDependencies`, `tslib` and the Node builtins; subpath imports (`lit/decorators.js`) match too.
- `bundleDependencies`: Modules to bundle even though they would be external.
- `sourcemap` (default `true`): `true`, `false`, `'inline'` or `'hidden'`.
- `treeshake` (default `true`): Rollup tree-shaking.
- `minify` (default: only IIFE): `true`/`false` for every format, or `{ esm?, cjs?, iife?, umd? }`.
- `replace`: Compile-time replacements, e.g. `{ "__VERSION__": "\"1.0.0\"" }`.
- `tsconfigPaths` (default `true`): Resolve the `paths` aliases of the workspace `tsconfig.base.json`.
- `outputManifest` (default `true`): Write `.build-manifest.json`; a string sets its file name.
- `concurrency` (default: half the CPU cores, 1-6): How many JavaScript builds run at once. Declaration builds always run one at a time, after them, to keep memory in check.
- `clean` (default `true`): Empty the output folder first. Never in watch mode.
- `watch` (default `false`): Build, then rebuild after every change under the project root. A rebuild is the same build (type check, every format, manifest); a failed rebuild is reported and watching goes on.

A type error fails the build before any output is written.

---

### 👀 Watch

Watch files and execute commands on changes with path placeholder support.

**Usage:**

```json
{
  "targets": {
    "watch-assets": {
      "executor": "@telperion/nx-utils:watch",
      "options": {
        "glob": "src/**/*.scss",
        "command": "sass <path> dist/<fileName>.css"
      }
    }
  }
}
```

**Options:**

- `glob` (required): Glob pattern(s) to watch
- `command` (required): Command(s) to run on file changes
  - Placeholders:
    - `<path>`: Full file path
    - `<fileName>`: File name without extension (`a.min.css` → `a.min`)
    - `<fileExt>`: File extension without the dot (`a.min.css` → `css`)
- `platformVariables`: Platform-specific variable replacements (see Platform Runner)

**Behavior:**

- The commands run for every file that is added or changed, one after another; a failing command is logged and skips the remaining commands of that change.
- Changes of one file are handled one at a time: a change that comes while the previous run of the same file is going waits for it, and quick bursts of changes are folded into one run. Different files run independently.
- Ctrl+C stops watching.

---

### 💻 Platform Runner

Execute scripts with platform-specific variable substitution.

**Usage:**

```json
{
  "targets": {
    "run-script": {
      "executor": "@telperion/nx-utils:platform-runner",
      "options": {
        "script": "echo <<greeting>> world",
        "default": {
          "greeting": "Hello"
        },
        "win32": {
          "greeting": "Hello from Windows"
        },
        "darwin": {
          "greeting": "Hello from macOS"
        },
        "linux": {
          "greeting": "Hello from Linux"
        }
      }
    }
  }
}
```

**Options:**

- `script` (required): Script to execute (every `<<variableName>>` is replaced)
- `default` (required): Default variable values; the current platform's values override them
- `win32`: Windows-specific variables
- `darwin`: macOS-specific variables
- `linux`: Linux-specific variables
- `aix`: AIX-specific variables
- `freebsd`: FreeBSD-specific variables
- `openbsd`: OpenBSD-specific variables
- `sunos`: SunOS-specific variables
- `android`: Android-specific variables

**Behavior:**

- The script's exit code decides the result. Its output is logged as it comes, stderr included; output on stderr alone does not fail the executor.

---

### 🔁 Run For Each

Execute a command for each item in a list or glob pattern.

**Usage:**

```json
{
  "targets": {
    "process-files": {
      "executor": "@telperion/nx-utils:run-for-each",
      "options": {
        "command": "node process.js <item>",
        "items": ["file1.txt", "file2.txt", "file3.txt"],
        "parallel": true
      }
    }
  }
}
```

**Usage with glob:**

```json
{
  "executor": "@telperion/nx-utils:run-for-each",
  "options": {
    "command": "node lint.js <path>",
    "glob": "src/**/*.ts",
    "parallel": false
  }
}
```

**Options:**

- `command` (required): Command to run (`<item>` will be replaced)
- `items`: Array of items to iterate over
- `glob`: Glob pattern to get items from
  - Placeholders:
    - `<path>`: Full file path
    - `<fileName>`: File name without extension
    - `<fileExt>`: File extension
- `parallel`: Run commands in parallel (default: `true`); `false` runs them one after another
- `platformVariables`: Platform-specific variable replacements (see Platform Runner)

**Behavior:**

- Give exactly one of `items` or `glob`.
- The first command that exits with a non-zero code stops the others; the executor then returns `success: false` instead of throwing.

---

### 🗜️ Gzip Budget

Fail when the gzipped initial bundle of a built web app is over budget. The initial bundle is every
local script, stylesheet and `modulepreload` that `index.html` references, each gzipped. Angular's
`budgets` measure raw sizes only; this checks what a browser actually downloads.

**Usage:**

```json
{
  "targets": {
    "check-budget": {
      "executor": "@telperion/nx-utils:gzip-budget",
      "dependsOn": ["build"],
      "options": {
        "outputPath": "dist/apps/my-app/browser",
        "maximumWarning": "200kB",
        "maximumError": "250kB"
      }
    }
  }
}
```

**Options:**

- `outputPath` (required): The build output directory holding `index.html`, relative to the workspace root
- `maximumError` (required): Fails above this gzipped size (`b`, `kB`, `MB`, as in Angular budgets)
- `maximumWarning`: Warns above this gzipped size
- `index`: The page to read (default: `index.html`)
- `level`: gzip level 1–9 (default: `6`, a typical server setting)

---

### 🔗 Verify Exports

Fail when a built package imports a subpath of a workspace package (e.g.
`@acme/utils/array`) that the target package does not export, so a release can't
ship imports its consumers can't resolve. Every `.js`, `.cjs`, `.mjs` and declaration file in the
output is scanned.

It also fails when an ESM file (`.js`, `.mjs`) imports a subpath of another installed package that
Node's ESM loader may not resolve in every version a consumer can install. A package without an
`exports` map only resolves a subpath with its file extension (`@nestjs/common/constants.js`, not
`@nestjs/common/constants`, in Nest 11). So the subpath must be an exact key of the installed
package's `exports` map, or carry its file extension; a match through a pattern such as `./*`
alone is not enough, since an older version may not have it. `require()` calls, `.cjs` files and
Node builtins are not checked, and a package not installed at the workspace root is skipped with a
warning.

A target package's subpaths are its source `package.json` `exports` and `_exports` entries, the
entries its `ts-builder` build emits (resolved from the `entry` option, so the target need not
be built), plus its built `package.json` when it has been built (e.g. ng-packagr output). `fill-package-json` fails
when a declared `_exports` entry is missing from the generated `exports` map or an export points
at a file that is not in the output, so `_exports` is a reliable contract.

**Usage:** run it after `fill-package-json` in `publish/prepare`.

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

**Options:**

- `outputPath` (required): The built package's output directory, relative to the workspace root
- `scope`: npm scope whose packages must be in the workspace or installed (default: the scope of the project's own package name)

---

### 🔠 Verify File Names

Fail when two files or folders of a built package differ only in case. A case-insensitive
filesystem (Windows, macOS) holds one of them, so `npm install` loses the other: a `LICENSE` file
next to a `license/` subpath folder drops the folder, and `import … from '<pkg>/license'` fails
with `ERR_MODULE_NOT_FOUND`. Name the legal file `LICENSE.md` in a package with such a subpath.

**Usage:** run it last in `publish/prepare`, after everything is copied into the package.

```json
{
  "targets": {
    "publish/verify-file-names": {
      "executor": "@telperion/nx-utils:verify-file-names",
      "options": {
        "outputPath": "dist/libs/my-lib"
      }
    }
  }
}
```

**Options:**

- `outputPath` (required): The published package directory, relative to the workspace root

---

## Publish Plugin

The package root is also an Nx plugin. It infers the publish chain of every project tagged
`publish:npm` that has a `package.json`, so `project.json` files no longer repeat it:

```json
{
  "plugins": ["@telperion/nx-utils"]
}
```

```json
{
  "name": "my-lib",
  "tags": ["publish:npm"],
  "targets": {
    "build": {
      "executor": "@telperion/nx-utils:ts-builder",
      "options": { "outputPath": "dist/libs/my-lib" }
    }
  }
}
```

The output folder is the build target's `outputPath` (`dist/<project root>` without one); the
copied files are the project's `README.md`, `LICENSE` and `LICENSE.md`, those that exist.

| Target | What it runs |
| --- | --- |
| `publish` | `publish/prepare`, then `publish/to-npm` |
| `publish/prepare` | `build`, `publish/prepare/copy`, `publish/prepare/fill-package-json`, `publish/verify-exports`, `publish/verify-file-names` |
| `publish/prepare/copy` | `copy` of the README and license into the output folder |
| `publish/prepare/fill-package-json` | `fill-package-json` with `populateExports: {}` |
| `publish/verify-exports` | `verify-exports` on the output folder |
| `publish/verify-file-names` | `verify-file-names` on the output folder |
| `publish/to-npm` | `npm publish --access public` in the output folder |

Targets in `project.json` are merged over the inferred ones: give only the options that differ
(an array replaces the whole array). For example, extra files to publish:

```json
{
  "targets": {
    "publish/prepare/copy": {
      "options": { "input": ["libs/my-lib/README.md", "libs/my-lib/LICENSE", "libs/my-lib/bin"] }
    }
  }
}
```

**Options** (in `nx.json`, `{ "plugin": "@telperion/nx-utils", "options": { … } }`):

- `tag` (default `publish:npm`): Tag that marks a project as an npm package
- `buildTarget` (default `build`): Target whose `outputPath` is the published folder, run first by `publish/prepare`
- `files` (default `["README.md", "LICENSE", "LICENSE.md"]`): Project-relative files copied into the output when they exist

---

## Development

### Building

```bash
nx build nx-utils
```

### Running Tests

```bash
nx test nx-utils
```

### Running the E2E Tests

Installs the built package from its npm tarball into a new Nx workspace and runs its targets there. `E2E_NX_VERSION`
picks the Nx version (default: `latest`):

```bash
E2E_NX_VERSION=23 nx run nx-utils:e2e
```

## Support this project

If this library helps you, please consider [sponsoring Telperion on GitHub](https://github.com/sponsors/telperiontech).

## License

[MIT](./LICENSE)

## Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

## Links

- [GitHub Repository](https://github.com/telperiontech/telperion)
- [npm Package](https://www.npmjs.com/package/@telperion/nx-utils)
- [Issues](https://github.com/telperiontech/telperion/issues)
