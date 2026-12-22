// Package collect keeps the jobs up to date by polling GitHub: what runs and
// waits now, and, in what time is left, the runs of the last weeks.
//
// Each account is read by a goroutine of its own, one request at a time, as
// GitHub asks for. An account or a repo that fails is tried again later and
// holds up none of the others.
package collect

import (
	"context"
	"log/slog"
	"strings"
	"sync"
	"time"

	"github.com/telperiontech/telperion/apps/switchyard/internal/github"
	"github.com/telperiontech/telperion/apps/switchyard/internal/jobs"
	"github.com/telperiontech/telperion/apps/switchyard/internal/match"
	"github.com/telperiontech/telperion/apps/switchyard/internal/store"
)

// Options configure a Collector.
type Options struct {
	Accounts    []*github.Account
	Store       *store.Store
	Machines    match.Machines
	HistoryDays int
	Log         *slog.Logger
	Now         func() time.Time // default time.Now
}

// Collector polls the accounts and keeps a jobs.Board.
type Collector struct {
	board    *jobs.Board
	accounts []*account
}

// New returns a collector whose board starts with what the store has. Repos of
// accounts that are no longer in the config are not watched any more.
func New(ctx context.Context, o Options) (*Collector, error) {
	if o.Now == nil {
		o.Now = time.Now
	}
	c := &Collector{}
	for _, gh := range o.Accounts {
		c.accounts = append(c.accounts, newAccount(o, gh))
	}
	repos, err := o.Store.Repos(ctx)
	if err != nil {
		return nil, err
	}
	for _, r := range repos {
		if err := c.adopt(ctx, o.Store, r); err != nil {
			return nil, err
		}
	}
	open, err := o.Store.UnfinishedJobs(ctx)
	if err != nil {
		return nil, err
	}
	var sources []jobs.Source
	for _, a := range c.accounts {
		sources = append(sources, a.source())
	}
	c.board = jobs.NewBoard(o.Machines, sources, open, o.Now())
	for _, a := range c.accounts {
		a.board = c.board
	}
	return c, nil
}

// adopt hands a repo of an earlier run to its account.
func (c *Collector) adopt(ctx context.Context, st *store.Store, r store.Repo) error {
	owner, _, _ := strings.Cut(r.Name, "/")
	for _, a := range c.accounts {
		if strings.EqualFold(a.gh.Owner, owner) {
			a.known[r.ID] = struct{}{}
			a.read = later(a.read, r.Read)
			return nil
		}
	}
	return st.ForgetRepo(ctx, r.ID)
}

// Board is what runs and waits.
func (c *Collector) Board() *jobs.Board { return c.board }

// Wake makes every repo due now, because a job seems to have started. It never
// blocks.
func (c *Collector) Wake() {
	for _, a := range c.accounts {
		select {
		case a.wake <- struct{}{}:
		default:
		}
	}
}

// Run polls until ctx ends.
func (c *Collector) Run(ctx context.Context) {
	var all sync.WaitGroup
	for _, a := range c.accounts {
		all.Go(func() { a.run(ctx) })
	}
	all.Wait()
}

func later(a, b time.Time) time.Time {
	if a.After(b) {
		return a
	}
	return b
}
