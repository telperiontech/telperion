# Claude Code plugins

This repository is a Claude Code plugin marketplace with two plugins:

- `telperion` gives Claude a catalog of the `@telperion/*` libraries and the go-kit Go module, so
  it reuses them before writing helpers in any project and suggests additions to the libraries.
- `rtcpeer` teaches Claude to integrate the `@rtcpeer/sdk` WebRTC SDK correctly (see
  [The rtcpeer plugin](#the-rtcpeer-plugin)).

## Install

In Claude Code, in any project:

```
/plugin marketplace add telperiontech/telperion
/plugin install telperion@telperion
/plugin install rtcpeer@telperion
```

Install only the plugins you need.

## Updates

The plugin has no `version` field, in `plugin.json` or in the marketplace entry, on purpose: Claude
Code then uses the commit SHA of the plugin folder as its version, so every merged catalog change
is a new version. Do not add a `version`: users would stay on it until someone bumps it by hand.

Auto-update is off by default for marketplaces outside Anthropic's. Turn it on for this one in
`~/.claude/settings.json`:

```json
{
  "extraKnownMarketplaces": {
    "telperion": {
      "source": { "source": "github", "repo": "telperiontech/telperion" },
      "autoUpdate": true
    }
  },
  "enabledPlugins": { "telperion@telperion": true, "rtcpeer@telperion": true }
}
```

or under **Marketplaces** in `/plugin`. Claude Code then refreshes the marketplace within ten minutes
of the first message of a session; the new catalog loads after `/reload-plugins` or at the next
launch. To update by hand: `/plugin marketplace update telperion`.

## Layout

| Path | What it is |
| --- | --- |
| `.claude-plugin/marketplace.json` | Marketplace manifest, lists the plugin |
| `plugins/telperion/.claude-plugin/plugin.json` | Plugin manifest |
| `plugins/telperion/skills/telperion-libraries/SKILL.md` | The skill: how to use the catalog, plus the generated package table |
| `plugins/telperion/skills/telperion-libraries/references/` | Generated: one file per package with its import paths, exports and doc summaries |
| `plugins/catalog-generator/` | Generator of the catalog (Nx project `claude-plugin`) |
| `plugins/rtcpeer/.claude-plugin/plugin.json` | rtcpeer plugin manifest |
| `plugins/rtcpeer/skills/rtcpeer/SKILL.md` | The rtcpeer skill, written by hand |
| `plugins/rtcpeer-check/` | Drift check of the rtcpeer skill against the live docs (Nx project `rtcpeer-plugin`) |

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

## The rtcpeer plugin

Its `rtcpeer` skill loads when a project uses or wants `@rtcpeer/sdk`. It holds no API details:
it sends Claude to the sources that always match the SDK, the `AGENT_GUIDE.md`, `README.md` and
type declarations of the installed package, and the Markdown version of the public documentation
(`https://rtcpeer.telperion.tr/llms.txt`, `/llms-full.txt` and `/docs/<page>.md`). On top of that
it says how to work: what to read for which task, the setup steps, the signaling choice, which
docs section to take each framework's code from, and what to check before handing over.

The SDK and its documentation live in a private repository, so this skill is written by hand and
copies only a few lines (the rule headings, the `.npmrc` lines, the `AGENTS.md` tip), each inside
`<!-- verbatim:start -->` / `<!-- verbatim:end -->`. `nx run rtcpeer-plugin:drift-check` fetches
the live docs and fails when:

- a documentation URL in the skill does not answer 200;
- `llms.txt` lists a page the skill does not link (add a row to the skill's table);
- a bold span or code line inside a verbatim block is no longer in `llms-full.txt`;
- a section the skill names in double quotes ("React") is no longer a heading there.

CI runs it (`.github/workflows/rtcpeer-plugin.check.yml`) on changes to the plugin and every
Monday, since the docs change outside this repository.

Keep the skill free of private details: only the public site, the public package names and the
documented public endpoints (the npm registry and relay URLs from the docs).
