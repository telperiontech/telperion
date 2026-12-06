package githubworkflow

import (
	"context"
	"errors"
	"sync"

	"github.com/telperiontech/telperion/apps/beacon/internal/adapter/githubapi"
	"github.com/telperiontech/telperion/apps/beacon/internal/platform"
)

// cacheSize bounds each cache; a full one starts over.
const cacheSize = 256

// conditional keeps the last answer of each conditional request (by its
// ETagKey), so a 304 Not Modified answers with it.
type conditional[T any] struct {
	mu   sync.Mutex
	last map[string]T
}

// get sends call (which has an ETagKey). A 304 for an answer this cache does
// not hold (it started over) asks again without the ETag.
func (c *conditional[T]) get(ctx context.Context, api githubapi.API, call githubapi.Call) (T, error) {
	var out T
	err := api.Do(ctx, call, &out)
	if errors.Is(err, platform.ErrNotModified) {
		if v, ok := c.load(call.ETagKey); ok {
			return v, nil
		}
		api.Client.ForgetETag(call.ETagKey)
		err = api.Do(ctx, call, &out)
	}
	if err != nil {
		return out, err
	}
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.last == nil || len(c.last) >= cacheSize {
		c.last = map[string]T{}
	}
	c.last[call.ETagKey] = out
	return out, nil
}

func (c *conditional[T]) load(key string) (T, bool) {
	c.mu.Lock()
	defer c.mu.Unlock()
	v, ok := c.last[key]
	return v, ok
}

// fixed keeps answers that never change (a compare of two commits), so they
// are asked for once.
type fixed[T any] struct {
	mu   sync.Mutex
	seen map[string]T
}

func (f *fixed[T]) get(key string, read func() (T, error)) (T, error) {
	f.mu.Lock()
	v, ok := f.seen[key]
	f.mu.Unlock()
	if ok {
		return v, nil
	}
	v, err := read()
	if err != nil {
		return v, err
	}
	f.mu.Lock()
	defer f.mu.Unlock()
	if f.seen == nil || len(f.seen) >= cacheSize {
		f.seen = map[string]T{}
	}
	f.seen[key] = v
	return v, nil
}
