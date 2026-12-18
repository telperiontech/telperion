## Register the plugin
The package root is also an Nx plugin. It infers the publish chain of every library tagged `publish:npm` that has a `package.json`, so each `project.json` no longer repeats the same seven targets.

```json
{
  "plugins": ["@telperion/nx-utils"]
}
```

Tag the library in its `project.json`:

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

## Inferred targets
The paths come from the project: the output folder is the build target's `outputPath` (`dist/<project root>` when it has none), and the copied files are the project's `README.md`, `LICENSE` and `LICENSE.md`, those that exist.

| Target | What it runs |
| --- | --- |
| `publish` | `publish/prepare`, then `publish/to-npm` |
| `publish/prepare` | `build`, `publish/prepare/copy`, `publish/prepare/fill-package-json --packageVersion=$PACKAGE_VERSION`, `publish/verify-exports`, `publish/verify-file-names`, one after another |
| `publish/prepare/copy` | `copy` of the README and license into the output folder |
| `publish/prepare/fill-package-json` | `fill-package-json` with `populateExports: {}` |
| `publish/verify-exports` | `verify-exports` on the output folder |
| `publish/verify-file-names` | `verify-file-names` on the output folder |
| `publish/to-npm` | `npm publish --access public` in the output folder |

Release with the version in `PACKAGE_VERSION`:

```bash
PACKAGE_VERSION=1.2.3 nx run my-lib:publish
```

Run `nx show project my-lib` to see the targets a project gets.

## Change what differs
Targets in `project.json` are merged over the inferred ones: an option you give replaces that option, and the others stay. An array replaces the whole array, so list every item.

```json
{
  "targets": {
    "publish/prepare/copy": {
      "options": {
        "input": ["libs/my-lib/README.md", "libs/my-lib/LICENSE", "libs/my-lib/bin"]
      }
    },
    "publish/prepare/fill-package-json": {
      "options": { "sideEffects": ["**/*.css"] }
    },
    "publish/prepare": {
      "options": {
        "commands": [
          "nx run my-lib:build",
          "nx run my-lib:build/worklets",
          "nx run my-lib:publish/prepare/copy",
          "nx run my-lib:publish/prepare/fill-package-json --packageVersion=$PACKAGE_VERSION",
          "nx run my-lib:publish/verify-exports",
          "nx run my-lib:publish/verify-file-names"
        ]
      }
    }
  }
}
```

## Options
Give them in `nx.json`:

```json
{
  "plugins": [
    {
      "plugin": "@telperion/nx-utils",
      "options": { "tag": "npm", "buildTarget": "bundle", "files": ["README.md", "LICENSE", "CHANGELOG.md"] }
    }
  ]
}
```

| Option | Default | Meaning |
| --- | --- | --- |
| `tag` | `publish:npm` | Tag that marks a project as an npm package |
| `buildTarget` | `build` | Target whose `outputPath` option is the folder that gets published, and that `publish/prepare` runs first |
| `files` | `["README.md", "LICENSE", "LICENSE.md"]` | Project-relative files copied into the output folder when they exist |
