## Budget the initial bundle
`gzip-budget` fails when the gzipped initial bundle of a built web app is over budget. The initial bundle is every local script, stylesheet and `modulepreload` that `index.html` references, each gzipped. Angular's `budgets` measure raw sizes only; this measures what a browser downloads.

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

Sizes take `b`, `kB` and `MB`, as in Angular budgets. `level` is the gzip level (`6`, a typical server setting).

## Options
<!-- demo: options-gzip-budget -->
