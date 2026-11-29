package main

import (
	"context"
	"os"

	"github.com/telperiontech/telperion/apps/frp-gate/internal/config"
	"github.com/telperiontech/telperion/apps/frp-gate/internal/store"
)

// backupCmd: frp-gate backup FILE|-
//
// VACUUM INTO writes a consistent copy while the server keeps running. With
// "-" the copy goes to stdout (written to a temporary file next to the
// database first), which suits `docker exec frp-gate frp-gate backup - > x.db`
// on a distroless image without a shell.
func backupCmd(args []string) int {
	if len(args) != 1 {
		return fail("usage: frp-gate backup FILE|-")
	}
	st, err := store.Open(config.DBPath(os.Getenv))
	if err != nil {
		return fail("backup: open database: %v", err)
	}
	defer st.Close()
	if err := st.Backup(context.Background(), args[0], os.Stdout); err != nil {
		return fail("backup: %v", err)
	}
	return 0
}
