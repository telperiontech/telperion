package main

import (
	"context"
	"fmt"
	"os"

	"github.com/telperiontech/telperion/apps/switchyard/internal/store"
)

// backup: switchyard backup FILE|-
//
// VACUUM INTO writes a consistent copy while the server keeps running. With
// "-" the copy goes to stdout, which suits
// `docker exec switchyard switchyard backup - > copy.db` on an image without a
// shell.
func backup(args []string) int {
	if len(args) != 1 {
		fmt.Fprintln(os.Stderr, "usage: switchyard backup FILE|-")
		return 2
	}
	path := dbPath(os.Getenv)
	if _, err := os.Stat(path); err != nil {
		return backupFailed(err) // opening it would create an empty one
	}
	st, err := store.Open(context.Background(), path)
	if err != nil {
		return backupFailed(err)
	}
	defer st.Close()
	if err := st.Backup(context.Background(), args[0], os.Stdout); err != nil {
		return backupFailed(err)
	}
	return 0
}

func backupFailed(err error) int {
	fmt.Fprintf(os.Stderr, "switchyard: backup: %v\n", err)
	return 1
}
