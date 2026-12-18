## Run a script per platform
`platform-runner` runs a script in which `<<name>>` takes a value per operating system: the values of the current platform (`win32`, `darwin`, `linux`, …, as Node's `process.platform` names it) over those of `default`.

```json
{
  "targets": {
    "start-tunnel": {
      "executor": "@telperion/nx-utils:platform-runner",
      "options": {
        "script": "<<frpc>> -c frpc.toml",
        "default": { "frpc": "./bin/frpc" },
        "win32": { "frpc": "bin\\frpc.exe" }
      }
    }
  }
}
```

## Options
<!-- demo: options-platform-runner -->
