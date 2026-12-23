// Command fakehistory fills the database at the given path with a busy month,
// for the memory check: 50,000 jobs in 15 repos, and two machines whose state
// changed every minute. The machines are those of examples/switchyard.yaml.
package main

import (
	"context"
	"database/sql"
	"log"
	"os"

	"github.com/telperiontech/telperion/apps/switchyard/internal/store"
)

var fill = []string{
	`WITH RECURSIVE n(i) AS (SELECT 0 UNION ALL SELECT i + 1 FROM n WHERE i < 30 * 1440 - 1)
	INSERT INTO machine_states (machine, since, until, online, power, busy, capacity)
	SELECT machine, unixepoch() - (i + 1) * 60, unixepoch() - i * 60, 1, 'ac', i % 9, 8
	FROM n, (SELECT 'laptop' AS machine UNION ALL SELECT 'desktop')`,

	`WITH RECURSIVE n(i) AS (SELECT 0 UNION ALL SELECT i + 1 FROM n WHERE i < 49999)
	INSERT INTO jobs (id, run_id, attempt, repo_id, workflow, name, branch, labels, runner, runner_group, status, conclusion, created, started, completed)
	SELECT 1000000000 + i, 1000000000 + i, 1, 1 + i % 15, 'CI', 'build', 'main',
		iif(i % 3 = 0, '["self-hosted","laptop-box"]', iif(i % 3 = 1, '["self-hosted","desktop-box"]', '["ubuntu-latest"]')),
		'runner-' || i, iif(i % 3 = 2, 'GitHub Actions', 'Default'), 'completed', iif(i % 10 = 0, 'failure', 'success'),
		unixepoch() - i * 50 - 700 - i % 300, unixepoch() - i * 50 - 600, unixepoch() - i * 50
	FROM n`,
}

func main() {
	path := os.Args[1]
	st, err := store.Open(context.Background(), path) // makes the tables
	if err != nil {
		log.Fatal(err)
	}
	st.Close()
	db, err := sql.Open("sqlite", path)
	if err != nil {
		log.Fatal(err)
	}
	for _, stmt := range fill {
		if _, err := db.Exec(stmt); err != nil {
			log.Fatal(err)
		}
	}
	if err := db.Close(); err != nil {
		log.Fatal(err)
	}
}
