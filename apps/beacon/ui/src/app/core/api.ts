/** The JSON shapes of Beacon's API (internal/api, internal/model, internal/store). */

export type Stage = 'tagged' | 'built' | 'published' | 'deployed';
export type State = 'missing' | 'pending' | 'ok' | 'failed';

export interface TargetCell {
  target: string;
  state: State;
  since?: string;
  url?: string;
  detail?: string;
}

export interface Cell {
  state: State;
  since?: string;
  url?: string;
  detail?: string;
  targets?: TargetCell[];
}

export interface VersionCells {
  version: string;
  firstSeen: string;
  cells: Partial<Record<Stage, Cell>>;
}

export interface Gap {
  version: string;
  from: Stage;
  to: Stage;
  state: State;
  since: string;
  stuck: boolean;
}

export interface Links {
  repo?: string;
  ci?: string;
  registry?: string;
  registryKind?: 'npm' | 'ghcr' | 'dockerhub';
}

export interface PackageView {
  name: string;
  project: string;
  chain: Stage[];
  targets: string[];
  latest: VersionCells | null;
  gaps: Gap[];
  links: Links;
  actions: Actions;
  unreleased?: Unreleased;
  activeRun?: RunRef;
}

export interface Overview {
  packages: PackageView[];
  at: string;
}

export interface BeaconEvent {
  id: number;
  at: string;
  package: string;
  version: string;
  stage: Stage;
  target?: string;
  state: State;
  url?: string;
  detail?: string;
}

export interface PackageDetail extends PackageView {
  versions: VersionCells[];
  events: BeaconEvent[];
  runs: Run[];
}

export interface AuditEntry {
  id: number;
  at: string;
  source: string;
  actor: string;
  action: string;
  object: string;
  detail: string;
}

export interface JobStatus {
  key: string;
  layer: string;
  packages: string[];
  tier: 'hot' | 'warm' | 'cold' | 'backoff';
  lastPoll?: string;
  nextPoll: string;
  lastError?: string;
  failures: number;
}

export interface Actions {
  release: boolean;
  deploy: string[];
  rerun: boolean;
}

export interface Unreleased {
  package: string;
  tag: string;
  branch: string;
  commits: number;
  url?: string;
  checked?: string;
}

export interface RunRef {
  id: number;
  title: string;
}

export type ActionKind = 'release' | 'deploy' | 'rerun';

/** What a step of a plan does. A re-run is a one-click action only. */
export type PlanStepType = 'release' | 'update-deps' | 'deploy';
export type StepType = PlanStepType | 'rerun';
export type Via = 'commit' | 'pr';

/** One step of a plan as written (model.PlanStep). */
export interface PlanStep {
  key: string;
  type: PlanStepType;
  package: string;
  needs?: string[];
  bump?: string;
  version?: string;
  until?: Stage;
  noBatch?: boolean;
  deps?: string[];
  via?: Via;
  target?: string;
}

/** A plan: a recipe (named; managed when it comes from the config file) or an ad-hoc plan. */
export interface Plan {
  name?: string;
  failFast?: boolean;
  steps: PlanStep[];
  managed?: boolean;
}

/**
 * What to preview or start (POST /api/actions/preview, /api/actions): a one-click action (kind
 * and its fields), a recipe by name, or an ad-hoc plan.
 */
export interface ActionRequest {
  kind?: ActionKind;
  package?: string;
  bump?: string; // major | minor | patch
  version?: string;
  target?: string;
  /** Release: preview the release notes, to review and edit them before it starts. */
  notes?: boolean;
  /** Release: the targets to deploy the released version on once it is published, by target (true = deploy). */
  deploy?: Record<string, boolean>;
  recipe?: string;
  plan?: Plan;
}

/** One dependency range an update-deps step sets. */
export interface DepChange {
  package: string;
  name: string;
  version: string;
  from?: string;
  to: string;
}

export type StepState =
  | 'waiting' | 'ready' | 'blocked' | 'triggering' | 'running' | 'paused' | 'done' | 'failed' | 'skipped' | 'cancelled';
export type RunState = 'running' | 'done' | 'failed' | 'cancelled';

export interface Step {
  key: string;
  type: StepType;
  package: string;
  bump?: string;
  version?: string;
  from?: string;
  tag?: string;
  target?: string;
  until?: Stage;
  branch?: string;
  commit?: string;
  needs?: string[];
  noBatch?: boolean;
  /** Release notes: in a preview, the ones Beacon writes; in a run, the ones edited in the preview. */
  notes?: string;
  via?: Via;
  file?: string;
  deps?: DepChange[];
  pr?: number;
  attempt?: number;
  adopted?: boolean;
  state: StepState;
  detail?: string;
  url?: string;
  /** deploy: the deployment it started (none when the target ran the version already). */
  deployId?: string;
  fired?: string;
  finished?: string;
}

/** A prerequisite workflow's state for the commit a release tags (internal/model Check). */
export interface Check {
  workflow: string;
  state: State;
  detail: string;
  url?: string;
  sha?: string;
}

export interface StepPreview extends Step {
  action: string;
  major?: boolean;
  unreleased?: number;
  waits?: string[];
  /** The prerequisite workflows the release waits for; pending ones are also in waits, failed ones in the errors. */
  requires?: Check[];
}

export interface Preview {
  request: ActionRequest;
  title: string;
  recipe?: string;
  failFast?: boolean;
  plan?: Plan;
  steps: StepPreview[];
  errors: string[];
  warnings: string[];
  major: boolean;
  fingerprint: string;
}

/** One version's release in a changelog. */
export interface ChangelogEntry {
  version: string;
  tag: string;
  url: string;
  date: string;
  prerelease?: boolean;
  /** Markdown. */
  body: string;
  /** The body as GitHub renders it. */
  bodyHtml: string;
}

/** A package's changelog compiled from its releases, newest version first. */
export interface Changelog {
  package: string;
  entries: ChangelogEntry[];
  /** Why there are no entries, when the package cannot have any. */
  note?: string;
}

export interface Run {
  id: number;
  title: string;
  state: RunState;
  source: string;
  actor: string;
  recipe?: string;
  failFast?: boolean;
  plan?: Plan;
  created: string;
  finished?: string;
  steps: Step[];
}

/** A change of the step itself: its state, detail, URL or deployment. */
export interface StepTimelineEntry {
  kind: 'step';
  at: string;
  state: StepState;
  attempt?: number;
  detail?: string;
  url?: string;
  /** The deployment the step started. */
  ref?: string;
}

/** A stage transition of the step's version (on its target, for a deploy). */
export interface StageTimelineEntry {
  kind: 'stage';
  at: string;
  stage: Stage;
  state: State;
  target?: string;
  detail?: string;
  url?: string;
  /** The platform's id of what was observed, e.g. the CI run. */
  ref?: string;
}

/** A CI job of the step's version starting or finishing, at the time the CI reports. */
export interface JobTimelineEntry {
  kind: 'job';
  at: string;
  /** The job's name. */
  job: string;
  state: State;
  /** "started", or the job's conclusion. */
  detail?: string;
  attempt?: number;
  url?: string;
  /** The job's id. */
  ref?: string;
}

/** The checks of the step's version on its registry, summed: the first miss, the latest, the find. */
export interface CheckTimelineEntry {
  kind: 'check';
  at: string;
  stage: Stage;
  state: State;
  detail?: string;
  /** Checks link nowhere. */
  url?: undefined;
}

export type TimelineEntry = StepTimelineEntry | StageTimelineEntry | JobTimelineEntry | CheckTimelineEntry;

/** One step of a CI job, in the CI's words (GitHub Actions: queued, in_progress, completed; success, failure, ...). */
export interface CiJobStep {
  number: number;
  name: string;
  status: string;
  conclusion?: string;
  started?: string;
  completed?: string;
}

/** One job of a CI run (its latest attempt), as last reported. */
export interface CiJob {
  id: string;
  run: string;
  attempt?: number;
  name: string;
  status: string;
  conclusion?: string;
  started?: string;
  completed?: string;
  url?: string;
  steps: CiJobStep[];
}

/** What a step went through: its timeline, oldest first, and its version's CI jobs (release and re-run steps). */
export interface StepHistory {
  entries: TimelineEntry[];
  jobs: CiJob[];
}

/** GET /api/runs/:id/steps/:key/logs/jobs/:job?tail=N: the last part of a CI job's log, from a line start. */
export interface JobLogTail {
  /** Its byte offset in the whole log. */
  start: number;
  /** The whole log's size in bytes. */
  size: number;
  text: string;
}

/** One entry of a deployment's log. */
export interface DeployLogEntry {
  at?: string;
  /** stdout | stderr */
  stream?: string;
  command?: string;
  output: string;
  /** The platform's own debug output. */
  hidden?: boolean;
}

/** One message of GET /api/runs/:id/steps/:key/logs/deploy (server-sent events). */
export type DeployLogMessage =
  | { type: 'entries'; from?: number; entries: DeployLogEntry[] }
  | { type: 'end'; status: string }
  | { type: 'error'; message: string }
  | { type: 'problem'; message: string };

/** GET /api/runs/:id/timeline: each step's history by step key (none before it loads). */
export type RunTimeline = Partial<Record<string, StepHistory>>;

/** One server-sent event (/api/events): what changed. */
export interface Notice {
  packages: string[];
  runs?: number[];
}

/** A permission of an API token (internal/access). */
export type Scope = 'read' | 'logs' | 'start' | 'major' | 'control' | 'recipes';

/** What an API token may do: its scopes, and limits (empty: no limit). */
export interface TokenPolicy {
  scopes: Scope[];
  /** Package names or globs (ng-*). */
  packages?: string[];
  recipes?: string[];
  kinds?: StepType[];
  targets?: string[];
}

/** An API token as GET /api/tokens lists it: from the UI (beacon) or the config file (read-only). Never the token itself. */
export interface ApiToken {
  name: string;
  kind: 'beacon' | 'config';
  /** The first characters after bcn_. */
  hint?: string;
  policy: TokenPolicy;
  state: 'active' | 'expired' | 'revoked';
  created?: string;
  expires?: string;
  lastUsed?: string;
  revoked?: string;
}

/** POST /api/tokens. */
export interface NewToken {
  name: string;
  policy: TokenPolicy;
  /** Absent: never expires. */
  expiresInDays?: number;
}

/** The answer to POST /api/tokens: the token's secret is in it once. */
export interface CreatedToken {
  token: ApiToken;
  secret: string;
}

/** GET /api/config: the config Beacon runs with, as YAML (`beacon export`). */
export interface StoredConfig {
  yaml: string;
  /** Recipes saved in the UI: in the YAML, but not in the config file. */
  ui_recipes: string[];
}

/** One change applying the config file would make (internal/declare). */
export interface ConfigChange {
  op: '+' | '-' | '~';
  kind: string;
  name: string;
  fields?: string[];
}

/** GET /api/config/file: the config file (BEACON_CONFIG) as on disk, and what the next start would change. */
export interface FileConfig {
  path: string;
  yaml: string;
  changes: ConfigChange[];
  /** Why the file cannot be read or applied. */
  error?: string;
}
