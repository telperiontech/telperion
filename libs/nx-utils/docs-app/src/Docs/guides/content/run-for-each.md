## Run a command per item
`run-for-each` runs its command once per item: `<item>` is the item of `items`, and for the files of `glob` there are `<path>`, `<fileName>` (without the extension) and `<fileExt>`. The runs are parallel unless `parallel` is `false`.

```json
{
  "targets": {
    "process-files": {
      "executor": "@telperion/nx-utils:run-for-each",
      "options": {
        "command": "node process.js <item>",
        "items": ["file1.txt", "file2.txt", "file3.txt"]
      }
    },
    "lint-each": {
      "executor": "@telperion/nx-utils:run-for-each",
      "options": {
        "command": "node lint.js <path>",
        "glob": "src/**/*.ts",
        "parallel": false
      }
    }
  }
}
```

`platformVariables` replaces `<<name>>` with a value per operating system, as in [`platform-runner`](/nx-utils/guides/platform-runner).

## Options
<!-- demo: options-run-for-each -->
