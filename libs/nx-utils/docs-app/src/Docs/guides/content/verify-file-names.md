## Check file names for case
`verify-file-names` fails when two files or folders of a built package differ only in case. A case-insensitive filesystem (Windows, macOS) holds one of them, so `npm install` loses the other: a `LICENSE` file next to a `license/` subpath folder drops the folder, and `import … from '<package>/license'` fails with `ERR_MODULE_NOT_FOUND`. Name the legal file `LICENSE.md` in a package with such a subpath.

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

Run it last in `publish/prepare`, after everything is copied into the package.

## Options
<!-- demo: options-verify-file-names -->
