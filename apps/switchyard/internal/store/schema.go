package store

// migrations are applied in order (go-kit sqlitex, PRAGMA user_version).
// Never edit a released migration: append a new one.
var migrations = []string{schemaV1, schemaV2, schemaV3}

// A machine_states row is one unchanged state of a machine, from since to
// until (unix seconds). until of the newest row is moved on while the server
// runs, so a gap between two rows is a time in which it did not.
const schemaV1 = `
CREATE TABLE settings (
	key   TEXT PRIMARY KEY,
	value BLOB NOT NULL
);

CREATE TABLE machine_states (
	id       INTEGER PRIMARY KEY,
	machine  TEXT NOT NULL,
	since    INTEGER NOT NULL,
	until    INTEGER NOT NULL,
	online   INTEGER NOT NULL,
	power    TEXT NOT NULL DEFAULT '',
	busy     INTEGER NOT NULL DEFAULT 0,
	capacity INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX machine_states_by_machine ON machine_states (machine, since);
CREATE INDEX machine_states_by_until ON machine_states (until);
`

// Jobs from GitHub. All ids are GitHub's; times are unix seconds, 0 for none.
//
// repos.read_at is the last successful poll, repos.listed_from the start of
// the oldest day whose runs were looked up for the history (0: none yet).
//
// A runs row says how far a run was read (runState), so a restart neither
// forgets a run that was going on nor reads finished ones again.
//
// jobs.labels is a JSON array. Which machine a job belongs to is not stored:
// it follows from the labels and the config (internal/match).
const schemaV2 = `
CREATE TABLE repos (
	id          INTEGER PRIMARY KEY,
	name        TEXT NOT NULL,
	read_at     INTEGER NOT NULL DEFAULT 0,
	listed_from INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE runs (
	id      INTEGER PRIMARY KEY,
	repo_id INTEGER NOT NULL,
	attempt INTEGER NOT NULL,
	created INTEGER NOT NULL,
	updated INTEGER NOT NULL,
	state   INTEGER NOT NULL
);
CREATE INDEX runs_unread ON runs (repo_id) WHERE state < 2;
CREATE INDEX runs_by_updated ON runs (updated);

CREATE TABLE jobs (
	id           INTEGER PRIMARY KEY,
	run_id       INTEGER NOT NULL,
	attempt      INTEGER NOT NULL,
	repo_id      INTEGER NOT NULL,
	workflow     TEXT NOT NULL DEFAULT '',
	name         TEXT NOT NULL DEFAULT '',
	branch       TEXT NOT NULL DEFAULT '',
	labels       TEXT NOT NULL DEFAULT '[]',
	runner       TEXT NOT NULL DEFAULT '',
	runner_group TEXT NOT NULL DEFAULT '',
	status       TEXT NOT NULL,
	conclusion   TEXT NOT NULL DEFAULT '',
	created      INTEGER NOT NULL,
	started      INTEGER NOT NULL DEFAULT 0,
	completed    INTEGER NOT NULL DEFAULT 0,
	url          TEXT NOT NULL DEFAULT ''
);
CREATE INDEX jobs_by_run ON jobs (run_id);
CREATE INDEX jobs_unfinished ON jobs (repo_id) WHERE status <> 'completed';
CREATE INDEX jobs_by_completed ON jobs (completed DESC, id DESC) WHERE status = 'completed';
CREATE INDEX jobs_by_repo ON jobs (repo_id, completed DESC, id DESC) WHERE status = 'completed';
`

// The last report of each machine, as JSON (machines.Report), so that what a
// machine offers is known while it is off, also after a restart.
const schemaV3 = `
CREATE TABLE machine_reports (
	machine  TEXT PRIMARY KEY,
	received INTEGER NOT NULL,
	report   TEXT NOT NULL
);
`
