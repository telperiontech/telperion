## Copy files
`copy` copies files by glob into the output, e.g. the README and LICENSE into a package before it is published. A string is a glob copied into `output`; an object gives one input its own output folder, string replacements and image sizes.

```json
{
  "targets": {
    "publish/prepare/copy": {
      "executor": "@telperion/nx-utils:copy",
      "options": {
        "input": [
          "libs/my-lib/README.md",
          "libs/my-lib/LICENSE",
          { "path": "libs/my-lib/src/icon/icons.css", "output": "dist/libs/my-lib/icon" }
        ],
        "output": "dist/libs/my-lib"
      }
    }
  }
}
```

## Replace strings and resize images
`replace` replaces strings in a copied file; `#{NAME}` takes the value of the environment variable `NAME`. `resize` writes an image at one size (`40`, `[80, 60]`) or at several, with `{name}` and `{ext}` in the file names.

```json
{
  "executor": "@telperion/nx-utils:copy",
  "options": {
    "input": [
      {
        "path": "src/config.json",
        "output": "dist",
        "replace": { "VERSION": "1.0.0", "BUILD_DATE": "#{BUILD_DATE}" }
      },
      {
        "path": "src/icon.png",
        "output": "dist/icons",
        "resize": {
          "20x20": "{name}-20x20.{ext}",
          "128x128": "{name}-128x128.{ext}"
        }
      }
    ],
    "output": "dist"
  }
}
```

`watch: true` copies again whenever an input changes.

## Options
`input` takes one input or a list; the rows under `input[]` are the fields of an input object in a list.

<!-- demo: options-copy -->
