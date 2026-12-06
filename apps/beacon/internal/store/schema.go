package store

// migrations are applied in order (go-kit sqlitex, PRAGMA user_version).
// Never edit a released migration: append a new one.
var migrations = []string{schemaV1, schemaV2, schemaV3, schemaV4, schemaV5, schemaV6, schemaV7, schemaV8, schemaV9}

// schemaV9: whether a finished run was reported (notify.alertmanager). Runs
// that finished before are taken as reported, so an upgrade sends nothing old.
const schemaV9 = `
ALTER TABLE plan_runs ADD COLUMN notified INTEGER NOT NULL DEFAULT 0;
UPDATE plan_runs SET notified = 1 WHERE state != 'running';
CREATE INDEX plan_runs_unnotified ON plan_runs (id) WHERE notified = 0;
`

// schemaV8: idempotency keys of the automation API's starts, per token: the
// request's hash and, once it started, its run. Kept 24 hours.
const schemaV8 = `
CREATE TABLE idempotency_keys (
	caller  TEXT NOT NULL,
	key     TEXT NOT NULL,
	request BLOB NOT NULL,
	run     INTEGER,
	at      INTEGER NOT NULL,
	PRIMARY KEY (caller, key)
) WITHOUT ROWID;
`

// schemaV7: API tokens created in the UI. Only the token's SHA-256 is kept,
// with a hint to tell tokens apart. A name is unique among the tokens that are
// not revoked; revoked and expired rows stay for the audit log.
const schemaV7 = `
CREATE TABLE api_tokens (
	id         INTEGER PRIMARY KEY,
	name       TEXT NOT NULL,
	hint       TEXT NOT NULL,
	hash       BLOB NOT NULL UNIQUE,
	policy     TEXT NOT NULL,
	created_at INTEGER NOT NULL,
	expires_at INTEGER,
	last_used  INTEGER,
	revoked_at INTEGER
);
CREATE UNIQUE INDEX api_tokens_active_name ON api_tokens (name) WHERE revoked_at IS NULL;
`

// schemaV6: the checks of a version on its registry while a release waits for
// it (step progress): one row per version, summing the checks. Pruned by the
// events' age limit.
const schemaV6 = `
CREATE TABLE artifact_checks (
	package  TEXT NOT NULL,
	version  TEXT NOT NULL,
	first    INTEGER NOT NULL,
	last     INTEGER NOT NULL,
	count    INTEGER NOT NULL,
	found_at INTEGER NOT NULL DEFAULT 0,
	problem  TEXT NOT NULL DEFAULT '',
	PRIMARY KEY (package, version)
) WITHOUT ROWID;
`

// schemaV5: the jobs of CI runs, as last reported (step progress). A row per
// job id: a re-run's jobs get new ids, so earlier attempts stay. Pruned by the
// events' age limit.
const schemaV5 = `
CREATE TABLE ci_jobs (
	package    TEXT NOT NULL,
	version    TEXT NOT NULL,
	job        TEXT NOT NULL,
	run        TEXT NOT NULL,
	attempt    INTEGER NOT NULL DEFAULT 0,
	name       TEXT NOT NULL,
	status     TEXT NOT NULL,
	conclusion TEXT NOT NULL DEFAULT '',
	started    INTEGER NOT NULL DEFAULT 0,
	completed  INTEGER NOT NULL DEFAULT 0,
	url        TEXT NOT NULL DEFAULT '',
	steps      TEXT NOT NULL DEFAULT '[]',
	seen       INTEGER NOT NULL,
	PRIMARY KEY (package, version, job)
) WITHOUT ROWID;
`

// schemaV4: the platform id of an observation, and the history of each plan
// step (step progress and logs).
const schemaV4 = `
ALTER TABLE stage_states ADD COLUMN ref TEXT NOT NULL DEFAULT '';
ALTER TABLE events ADD COLUMN ref TEXT NOT NULL DEFAULT '';

-- What a step went through: one row per change of its state, detail, URL or
-- deployment, written with the step. Pruned with the run and by the events'
-- age limit.
CREATE TABLE step_events (
	id      INTEGER PRIMARY KEY,
	run     INTEGER NOT NULL REFERENCES plan_runs(id) ON DELETE CASCADE,
	step    TEXT NOT NULL,
	at      INTEGER NOT NULL,
	attempt INTEGER NOT NULL DEFAULT 0,
	state   TEXT NOT NULL,
	detail  TEXT NOT NULL DEFAULT '',
	url     TEXT NOT NULL DEFAULT '',
	ref     TEXT NOT NULL DEFAULT ''
);
CREATE INDEX step_events_by_step ON step_events (run, step, id);
`

// schemaV3: recipes, and what a run was started from (Phase 3).
const schemaV3 = `
CREATE TABLE recipes (
	name    TEXT PRIMARY KEY,
	spec    TEXT NOT NULL,
	managed INTEGER NOT NULL DEFAULT 1
);
ALTER TABLE plan_runs ADD COLUMN recipe TEXT NOT NULL DEFAULT '';
ALTER TABLE plan_runs ADD COLUMN fail_fast INTEGER NOT NULL DEFAULT 0;
ALTER TABLE plan_runs ADD COLUMN plan TEXT NOT NULL DEFAULT '';
`

// schemaV2: unreleased changes, plan runs, locks (Phase 2).
const schemaV2 = `
CREATE TABLE unreleased (
	package TEXT PRIMARY KEY,
	tag     TEXT NOT NULL,
	branch  TEXT NOT NULL,
	commits INTEGER NOT NULL,
	url     TEXT NOT NULL DEFAULT '',
	checked INTEGER NOT NULL
) WITHOUT ROWID;

-- A plan run is a copy of the plan at start time. A step's data is the
-- model.Step as JSON; state and package are columns for the queries.
CREATE TABLE plan_runs (
	id       INTEGER PRIMARY KEY,
	title    TEXT NOT NULL,
	state    TEXT NOT NULL,
	source   TEXT NOT NULL,
	actor    TEXT NOT NULL,
	created  INTEGER NOT NULL,
	finished INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX plan_runs_by_state ON plan_runs (state, id);
CREATE TABLE plan_steps (
	run     INTEGER NOT NULL REFERENCES plan_runs(id) ON DELETE CASCADE,
	key     TEXT NOT NULL,
	pos     INTEGER NOT NULL,
	package TEXT NOT NULL,
	state   TEXT NOT NULL,
	data    TEXT NOT NULL,
	PRIMARY KEY (run, key)
) WITHOUT ROWID;
CREATE INDEX plan_steps_by_package ON plan_steps (package, state);

-- Leases on packages and repos: a restart knows what was held. A lock is
-- held by one step and released when it finishes.
CREATE TABLE locks (
	name  TEXT PRIMARY KEY,
	run   INTEGER NOT NULL,
	step  TEXT NOT NULL,
	since INTEGER NOT NULL
) WITHOUT ROWID;
`

const schemaV1 = `
CREATE TABLE settings (
	key   TEXT PRIMARY KEY,
	value BLOB NOT NULL
);

-- Configuration. Rows from the YAML file are managed; UI-made rows (a later
-- phase) are not, and apply never touches those. spec is the catalog object as
-- JSON, with secret references only.
CREATE TABLE projects (
	name    TEXT PRIMARY KEY,
	spec    TEXT NOT NULL,
	managed INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE packages (
	name    TEXT PRIMARY KEY,
	project TEXT NOT NULL REFERENCES projects(name) ON DELETE CASCADE,
	spec    TEXT NOT NULL,
	managed INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE targets (
	name    TEXT PRIMARY KEY,
	spec    TEXT NOT NULL,
	managed INTEGER NOT NULL DEFAULT 1
);

-- Observations: the latest state per key; transitions go to events.
CREATE TABLE versions (
	package    TEXT NOT NULL,
	version    TEXT NOT NULL,
	first_seen INTEGER NOT NULL,
	PRIMARY KEY (package, version)
) WITHOUT ROWID;
CREATE TABLE stage_states (
	package TEXT NOT NULL,
	version TEXT NOT NULL,
	stage   TEXT NOT NULL,
	target  TEXT NOT NULL DEFAULT '',
	state   TEXT NOT NULL,
	since   INTEGER NOT NULL,
	url     TEXT NOT NULL DEFAULT '',
	detail  TEXT NOT NULL DEFAULT '',
	PRIMARY KEY (package, version, stage, target)
) WITHOUT ROWID;
CREATE INDEX stage_states_by_target ON stage_states (package, stage, target, state);

-- Append-only log of transitions, pruned by count and age.
CREATE TABLE events (
	id      INTEGER PRIMARY KEY,
	at      INTEGER NOT NULL,
	package TEXT NOT NULL,
	version TEXT NOT NULL,
	stage   TEXT NOT NULL,
	target  TEXT NOT NULL DEFAULT '',
	state   TEXT NOT NULL,
	url     TEXT NOT NULL DEFAULT '',
	detail  TEXT NOT NULL DEFAULT ''
);
CREATE INDEX events_by_package ON events (package, id);

CREATE TABLE audit_log (
	id     INTEGER PRIMARY KEY,
	at     INTEGER NOT NULL,
	source TEXT NOT NULL,
	actor  TEXT NOT NULL,
	action TEXT NOT NULL,
	object TEXT NOT NULL,
	detail TEXT NOT NULL DEFAULT ''
);
`
