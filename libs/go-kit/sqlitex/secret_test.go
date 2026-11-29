package sqlitex

import (
	"bytes"
	"context"
	"testing"
)

func TestSecret(t *testing.T) {
	ctx := context.Background()
	db, err := Open(ctx, ":memory:", []string{"CREATE TABLE settings (key TEXT PRIMARY KEY, value BLOB NOT NULL)"}, Options{})
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	a, err := Secret(ctx, db, "k", 32)
	if err != nil || len(a) != 32 {
		t.Fatalf("first: %d bytes, %v", len(a), err)
	}
	b, err := Secret(ctx, db, "k", 32)
	if err != nil || !bytes.Equal(a, b) {
		t.Errorf("second read differs: %v", err)
	}
	if c, _ := Secret(ctx, db, "other", 32); bytes.Equal(a, c) {
		t.Error("two keys share a value")
	}
}
