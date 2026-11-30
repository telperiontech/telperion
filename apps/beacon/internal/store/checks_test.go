package store

import (
	"context"
	"testing"
	"time"

	"github.com/telperiontech/telperion/apps/beacon/internal/model"
)

func TestChecksOnTheTimeline(t *testing.T) {
	ctx := context.Background()
	st, now := openTest(t)
	first := *now
	if _, ok, _ := st.Check(ctx, "lib", "1.1.0"); ok {
		t.Fatal("a check before any was recorded")
	}

	record := func(found bool, problem string) {
		t.Helper()
		if err := st.RecordCheck(ctx, "lib", "1.1.0", found, problem); err != nil {
			t.Fatal(err)
		}
	}
	record(false, "")
	if got := checkEntries(mustCheck(t, st)); len(got) != 1 || got[0].Detail != "not on the registry yet" || !got[0].At.Equal(first) {
		t.Errorf("after one miss = %+v", got)
	}
	*now = now.Add(15 * time.Second)
	record(false, "")
	*now = now.Add(15 * time.Second)
	record(false, "GET https://registry.example.com/x: 503")
	got := checkEntries(mustCheck(t, st))
	if len(got) != 2 || got[1].State != string(model.Failed) || got[1].Detail != "the registry did not answer: GET https://registry.example.com/x: 503" {
		t.Errorf("after a failed check = %+v", got)
	}
	*now = now.Add(15 * time.Second)
	found := *now
	record(true, "")
	*now = now.Add(15 * time.Second)
	record(false, "") // a later miss (a cached answer) does not unfind it

	c := mustCheck(t, st)
	if c.Count != 5 || !c.FoundAt.Equal(found) || !c.First.Equal(first) {
		t.Errorf("sum = %+v", c)
	}
	got = checkEntries(c)
	if len(got) != 2 || got[0].Detail != "not on the registry yet" || got[1].State != string(model.OK) ||
		got[1].Detail != "on the registry, after 5 checks" || !got[1].At.Equal(found) {
		t.Errorf("found = %+v", got)
	}

	// Found on the first check: one entry.
	if err := st.RecordCheck(ctx, "lib", "1.2.0", true, ""); err != nil {
		t.Fatal(err)
	}
	c, _, _ = st.Check(ctx, "lib", "1.2.0")
	if got := checkEntries(c); len(got) != 1 || got[0].Detail != "on the registry, after 1 check" {
		t.Errorf("found at once = %+v", got)
	}
}

func mustCheck(t *testing.T, st *Store) ArtifactCheck {
	t.Helper()
	c, ok, err := st.Check(context.Background(), "lib", "1.1.0")
	if err != nil || !ok {
		t.Fatalf("check = %v %v", ok, err)
	}
	return c
}
