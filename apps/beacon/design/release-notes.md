# Release notes and changelog

Part of the [Beacon design](../DESIGN.md).

A package's GitHub releases are its changelog. Beacon creates a release (not only a tag) for every
version so that each one carries its notes, and the full changelog of a package is compiled from
those releases. Nothing is committed to the repo for it.

## Problem

`github-release` created releases with `generate_release_notes: true` and no previous tag. GitHub
then compares with the repo's previous release, which in a monorepo is usually another package's:
the notes list every pull request of the repo since then, and the "Full Changelog" link points at
the wrong range.

## Phases

### A: the package's previous tag

`ReleaseRequest.PreviousTag` is the package's latest tag before the release (the step's `From`
version through the tag pattern; empty for a first release). With `notes: generate`, the trigger
first calls `POST /releases/generate-notes` with `previous_tag_name`, then creates the release with
that `body`. The notes and the "Full Changelog" link cover the package's own range; their pull
requests are still the whole repo's. A first release has no previous tag to send, so GitHub still
picks the repo's previous release for it; B covers that case.

### B: notes of the package's path (`notes: package`)

GitHub cannot filter generated notes or a compare page by path, so Beacon writes the notes:

- The commits are those of `previousTag...commit` (compare API) that touch the package's path
  (commits API with `path`), the intersection `githubcompare` already counts, listed with pages.
- They are grouped by Conventional Commits type: breaking changes (`!`, `BREAKING CHANGE`),
  features, fixes, performance, reverts, other changes; merge commits are left out. A pull request
  number comes from a `(#123)` in the subject (no call per commit).
- The body has one fixed format, so that a compiled changelog reads the same for every version:
  the sections, then a link to `compare/<previous>...<tag>` (the whole repo's diff of that range)
  and to `commits/<tag>/<path>` (the path's history).
- `github-dispatch` inputs may use `{notes}`. A webhook receives no notes yet.
- A range longer than 1000 commits is listed partially (its newest commits), and the notes say so.
- The commits are listed when the step fires, under the repo lock; a failure to list them is
  retried like a failure to read the refs.

### C: edit the notes in the preview

- The release form has a "Review the release notes before it starts" checkbox, unticked by
  default. Unticked (a fast release), the preview shows no notes: they are written when the step
  fires. Ticked, the request asks for the notes
  (`notes: true`), and the preview of a release step carries the notes it would release: with
  `notes: package` the ones Beacon writes, with `notes: generate` the ones GitHub generates from the
  package's previous tag (`generate-notes`, which creates nothing). Recipes and plans release fast
  in the UI.
- The MCP `preview` and `start` tools always ask for the notes: they are written when the step
  fires whether or not the preview shows them, so an AI session shows the person the notes they
  are agreeing to, recipes and plans included. Both tools send the same request, so their
  fingerprints agree.
- With `notes: package`, when a release has commits in its path but every one of them is scoped to
  other packages only (so its notes list nothing of its own), the preview warns and names those
  commits: a change of the package was likely committed under another package's scope. Fix the
  scope (e.g. `fix(elements,dom-utils)`) or edit the notes. A package updated by an
  `update-deps` step of the plan is not warned about.
- The fingerprint includes what the notes were written from: the commits Beacon's notes list, or a
  hash of GitHub's notes. A commit or pull request landing in between moves the preview.
- For a step with `needs`, the preview's notes are as of the branch head now.
- The preview form sends the notes with the confirmation (`notes` by step key); Start stores those
  that differ from what Beacon wrote (line endings and surrounding white space do not count) on the
  step. Notes cannot be emptied. When the step fires, edited notes are used as they are; otherwise
  the notes are generated then, against the commit actually tagged (a step with `needs` includes what the
  steps before it committed).

### D: the full changelog

- Beacon reads the repo's releases when a changelog is asked for (`GET /releases`, up to 20 pages
  of 100, with `body_html` rendered by GitHub), keeps the non-draft ones whose tag matches the
  package's pattern, orders them by version (newest first), and joins them as
  `## [<version>](<release>) (<date>)` and the body, its headings moved below the entry's.
- The package page links to a Changelog page, which shows GitHub's rendering of each body
  (sanitized by Angular). `GET /api/packages/{name}/changelog` returns the entries,
  `GET /api/packages/{name}/changelog.md` the Markdown.
- A package with `tag_only: true` has no releases: its changelog says so instead of being empty.
  A package outside GitHub has none either.

Releases made before B keep their notes; they are not rewritten.
