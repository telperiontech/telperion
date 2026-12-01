# Claude Code plugin

This repository is a Claude Code plugin marketplace. Its `telperion` plugin gives Claude a catalog
of the `@telperion/*` libraries and the go-kit Go module, so it reuses them before writing helpers
in any project and suggests additions to the libraries.

## Install

In Claude Code, in any project:

```
/plugin marketplace add telperiontech/telperion
/plugin install telperion@telperion
```

`/plugin marketplace update telperion` pulls a newer catalog.

## Layout

| Path | What it is |
| --- | --- |
| `.claude-plugin/marketplace.json` | Marketplace manifest, lists the plugin |
| `plugins/telperion/.claude-plugin/plugin.json` | Plugin manifest |
| `plugins/telperion/skills/telperion-libraries/SKILL.md` | The skill: how to use the catalog, plus the generated package table |
| `plugins/telperion/skills/telperion-libraries/references/` | Generated: one file per package with its import paths, exports and doc summaries |
| `plugins/catalog-generator/` | Generator of the catalog (Nx project `claude-plugin`) |

## Regenerate the catalog

The catalog is generated from the sources: package manifests, the `tsconfig.base.json` paths (the
import paths), the TypeScript exports of each entry point with the first paragraph of their doc
comments, `executors.json` and Go package docs. Regenerate it after changing a library's public API
and commit the result:

```
nx run claude-plugin:catalog
```

`nx run claude-plugin:catalog-check` writes nothing and fails when the committed catalog is out of
date. CI runs it (`.github/workflows/claude-plugin.check.yml`) on pull requests and pushes to
`main` that touch `libs/`, `tsconfig.base.json`, `plugins/` or `.claude-plugin/`, so a library
change has to ship with its regenerated catalog. Only the block between the `catalog:start`/`catalog:end` markers of `SKILL.md` is generated;
the rest of the file is written by hand.

Exports without a doc comment appear without a summary, so a doc comment on every public export
also improves what Claude knows about it.
