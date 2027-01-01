# Beacon stores: extension, mobile and desktop

Part of the [Beacon design](../DESIGN.md). Agreed design; nothing of it is built yet. It builds on the
lifecycle in [deliveries.md](deliveries.md): a store is a deployment target whose deliveries are reviewed.

## Who does what

- **CI builds** the packages and attaches them to the version's GitHub Release. That is the `published`
  stage.
- **Beacon submits**: it streams the asset to the store, submits it and follows the review. The store
  credentials then live in one place, next to Beacon's other secrets, and no repo needs a submit workflow.
- **Or CI uploads and Beacon submits.** A build that is in the store already (an iOS build uploaded by the
  macOS job) is found and used. It is the same path: "make sure the package is there" has nothing to do.

The first version of an item, its store page, legal consents and age ratings are made by hand in the
store's console. Most APIs cannot do it.

**The cost of this choice:** whoever controls Beacon can submit a version of every configured item. So use
credentials limited to publishing where the store has them, and API tokens limited to `targets` and
`kinds`.

## Packages from a GitHub Release

A new artifact adapter binds the `published` stage to release assets:

```yaml
packages:
  my-extension:
    artifact:
      github-release:
        assets:
          chromium: "my-extension-{version}-chromium.zip"
          firefox: "my-extension-{version}-firefox.zip"
          source: "my-extension-{version}-source.zip"
```

A version is published when **every** listed asset is uploaded, like the image tags of an `oci` artifact. So
a failed build cannot be deployed, which it can for a package without an artifact (Beacon then takes the
latest tag).

### Transfers

- The asset is streamed from GitHub to the store, never stored on disk or held in memory: Beacon runs on a
  1 GB machine. Where a store wants parts with offsets (App Store Connect), each part is a range request.
- GitHub answers with a redirect to a signed URL. It is followed without the GitHub token
  (`NoRedirect`).
- The stream is hashed on the way and compared with the asset's digest and size. Upload and submit are
  separate calls, so a broken transfer is never submitted.
- Transfers run one at a time, outside the runner's goroutine, with a stall timeout instead of a total one.
- A restart during a transfer starts again at "make sure the package is there".

Library note: a streaming transfer (no total timeout, no body limit, hash and progress) is generic and
fits `go-kit`'s `httpclient`. To decide when it is written.

## Config

```yaml
targets:
  chrome:
    chrome-web-store: { publisher: "<publisher id>", key_file: /run/secrets/chrome-web-store.json }
  edge:
    edge-add-ons: { client_id: "<client id>", key_env: EDGE_ADDONS_KEY, key_expires: 2027-03-15 }
  firefox:
    firefox-add-ons: { issuer: "<jwt issuer>", key_env: AMO_SECRET }

projects:
  - name: my-project
    repo: example-org/my-extension
    packages:
      my-extension:
        artifact: { github-release: { assets: { ... } } }
        deploy:
          - chrome: { item: "<item id>", asset: chromium }
          - edge: { item: "<product id>", asset: chromium }
          - firefox: { item: "<add-on id>", asset: firefox, source: source, reviewer-notes: "Build: see README.md" }
```

- A target is an account at a store; a deploy entry is the item there. The entry's keys depend on the
  target's kind, so a deploy entry is decoded after its target is known.
- `go-live: auto` (default) publishes on approval. `manual` leaves the delivery `approved`, waiting on you.
  It is an error for a store without that choice.
- `review-time` overrides the store's default before a review counts as overdue.
- `reviewer-notes` is fixed text. Release notes for users come with the mobile phase, since none of the
  three extension stores needs them from Beacon: one file per language in the repo, read at the tag.

### Credentials

Referenced like every secret (`*_env`, `*_file`), never stored. `key_expires` is the date the key ends, typed
when it is created, because no API was found that tells it. Beacon warns 14 days before. A refused key is an error
of the target's poll, or of the step where the store has nothing to poll.

## Adapter interfaces

One shape for every place, Coolify included. Coolify's `Prepare` has nothing to do.

```go
// Place reports the deliveries it knows: the live version, and the one on its way.
type Place interface {
    Deliveries(ctx context.Context, pkg string, d catalog.Deploy) ([]model.Obs, error)
    Phases() []model.Phase // the ones it can report
}

// Deployer hands a version over.
type Deployer interface {
    // Inspect says what is in the way, for the preview and again before firing. No writes.
    Inspect(ctx context.Context, d catalog.Deploy, version string) (Standing, error)
    // Prepare makes sure the package is at the place. It adopts one that is there.
    Prepare(ctx context.Context, d catalog.Deploy, version string, assets Assets) (Prepared, error)
    // Submit hands it over. replace: the preview's tick.
    Submit(ctx context.Context, d catalog.Deploy, p Prepared, replace bool) (DeployRef, error)
}

// Optional capabilities, found by type assertion like today.
type Withdrawer interface {
    Withdraw(ctx context.Context, d catalog.Deploy, ref DeployRef) error
}
type Roller interface { // percent 100: to everyone. Releasing an approved version is the same call.
    RollOut(ctx context.Context, d catalog.Deploy, ref DeployRef, percent int) error
}
```

- **Idempotent like every write**: `Prepare` and `Submit` look first. A version that is in review already is
  adopted.
- **The platform id** (an operation, a submission, a deployment) stays on the observation's `Ref`, so a
  delivery can be followed without its run.
- **Unknown values** of a store's state are reported as `submitted` with the raw value as detail, never
  as an error: Google and Mozilla both add states or change the API.

### The `rollout` step

It comes with the mobile phase. `rollout: my-app, target: play-production, percent: 50` moves a delivery
that is `approved` or `rolling-out`. One step type covers "release the approved version" (100), a staged
rollout and its next steps. It is never started by time: a plan or a person does it.

## What the stores can do

From the official docs, 2027-01-01. Nothing was tested against a live account; "unconfirmed" means the docs
do not settle it.

| Store | Review state | Live version | A newer version during a review | Push |
| --- | --- | --- | --- | --- |
| Chrome Web Store (v2) | yes, without the reason | yes | withdraw first; v2 behaviour unconfirmed | no |
| Edge Add-ons (v1.1) | **no** | **not documented** | refused; no withdrawal by API | no |
| Firefox Add-ons (v5) | partly (`disabled` is ambiguous) | yes | replaces the waiting one (from its source code) | no |
| App Store, Mac App Store | yes | yes | withdraw first | signed webhooks |
| Google Play | yes | yes, as a version code | cancels the review unless told not to | no |
| Microsoft Store (MSIX) | yes | yes | delete the pending one; may be refused | no |
| Microsoft Store (MSI, EXE) | coarse | not found | refused | no |

### Chrome Web Store

- API v2; v1 ends on 2027-06-30. A service account can publish; one per publisher.
- `cancelSubmission` has a limit (6 a day in the dashboard, unconfirmed for the API).
- Each upload needs a higher version than the last one. Assume that after a rejection too: a fix is a new
  patch release.
- `go-live: manual` is its staged publish. A staged item falls back to a draft after 30 days, so Beacon
  shows that date. Percentages need more than 10,000 weekly active users.

### Edge Add-ons

- The publish operation's `Succeeded` appears to mean "submitted", not "certified". There is no later
  state. The delivery stays `submitted`, and is overdue after 7 business days.
- The live version is read from the address browsers ask for extension updates. It answers with a version
  but is **not documented** for this use, and for one tested extension it disagreed with another public
  endpoint. To verify with an own extension first. If it does not hold, the delivery is closed by hand.
- A rejection is only visible in Partner Center or by e-mail.
- Keys last 72 days: `key_expires` is required.

### Firefox Add-ons

- Upload, wait for the validation, then create the version. The source archive needs its own request,
  apart from release notes and compatibility.
- The source archive is required for bundled or minified code, with build steps that reproduce the package.
- A version number can never be used again. Listed versions are usually published after the automated
  validation; a review may follow at any time and disable a live version. So a `live` delivery can become
  `rejected`, and that is reported like any rejection.
- Mozilla says that the API may change without notice.

### App Store and Mac App Store

- A build can be uploaded through the REST API. Its size is needed first, and it is sent in parts.
- A version string takes several builds, so a rejected version could be fixed under the same number. Beacon
  still releases a new patch version: one tag is one build.
- A manual release cannot be undone. The phased release is a fixed 7-day curve that can be paused or opened
  to everyone, so `rollout` accepts only 100 there.
- "What's new" is required for every update.

### Google Play

- Channels are tracks; the same version code moves between them, which fits one target per track.
- Play knows version codes. Beacon submits with the version as the release name and reads it back from
  there; a release made by hand under another name is shown by its code and matched to no version.
- Beacon always commits with "error if in review", so a review is only replaced with the tick.
- Managed publishing can be seen but not triggered: that release waits on you, with a link to the console.

### Microsoft Store

- The MSIX submission API has the most detailed states and a percentage rollout. A rollout must be finished
  or halted before the next submission.
- Editing a submission in Partner Center blocks the API for it.
- The MSI and EXE API is a separate one that takes a package URL instead of an upload, so it gets an adapter
  of its own.

## To verify before building

- npm: whether a token that only reads can list staged versions (`GET /-/stage`; only the CLI's source shows
  it). If not, a built version that does not appear is shown as "probably waiting for your approval".
- Chrome: publishing and uploading during a review with API v2, and how a staged item goes live.
- Edge: the update address, and whether the notes for certification are sent as plain text or JSON.
- Microsoft: whether the submission API works with federated credentials instead of a secret.
