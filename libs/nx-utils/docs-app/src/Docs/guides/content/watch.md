## Run a command per changed file
`watch` watches one or more globs and runs its command for each file that changes. In the command, `<path>` is the file's path, `<fileName>` its name without the extension and `<fileExt>` its extension.

```json
{
  "targets": {
    "watch-styles": {
      "executor": "@telperion/nx-utils:watch",
      "options": {
        "glob": "src/**/*.scss",
        "command": "sass <path> dist/<fileName>.css"
      }
    }
  }
}
```

`platformVariables` replaces `<<name>>` with a value per operating system, as in [`platform-runner`](/nx-utils/guides/platform-runner).

## Options
<!-- demo: options-watch -->
