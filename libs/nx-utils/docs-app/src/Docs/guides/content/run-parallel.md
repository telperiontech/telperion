## Start commands in order, run them together
`run-parallel` starts its commands one after another and keeps them all running. A command with `readyWhen` holds the next one back until its output contains that text, e.g. an API that must listen before the web app starts; a plain string starts the next one at once.

```json
{
  "targets": {
    "dev": {
      "executor": "@telperion/nx-utils:run-parallel",
      "options": {
        "commands": [
          { "command": "nx serve api", "readyWhen": "listening on" },
          "nx serve web"
        ]
      }
    }
  }
}
```

- `stopWhenReady: true` ends a command once it is ready, e.g. a one-off generator before the dev servers
- `cwd` sets the folder of every command; a command's own `cwd` wins
- `aliases` replaces `<<key>>` in the commands

```json
{
  "executor": "@telperion/nx-utils:run-parallel",
  "options": {
    "commands": ["nx serve <<app>>", "nx test <<app>> --watch"],
    "aliases": { "app": "my-app" }
  }
}
```

## Options
<!-- demo: options-run-parallel -->
