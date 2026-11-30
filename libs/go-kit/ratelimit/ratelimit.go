// Package ratelimit is a token bucket per key (a caller, a remote address),
// kept in memory. Buckets that have filled up again are dropped, so the
// memory follows the number of recently active keys.
package ratelimit

import (
	"sync"
	"time"
)

// Limiter allows Burst requests at once and Rate requests a second after
// that, per key. The zero value refuses everything; set Rate and Burst.
type Limiter struct {
	Rate  float64          // tokens added per second
	Burst float64          // the bucket's size
	Now   func() time.Time // default time.Now

	mu      sync.Mutex
	buckets map[string]*bucket
}

type bucket struct {
	tokens float64
	at     time.Time
}

// pruneAt is the number of buckets above which full ones are dropped.
const pruneAt = 1024

// Allow takes cost tokens from key's bucket. When there are not enough, it
// takes none and says how long until there are.
func (l *Limiter) Allow(key string, cost float64) (ok bool, retryAfter time.Duration) {
	now := l.now()
	l.mu.Lock()
	defer l.mu.Unlock()
	if l.buckets == nil {
		l.buckets = map[string]*bucket{}
	}
	if len(l.buckets) >= pruneAt {
		l.prune(now)
	}
	b, found := l.buckets[key]
	if !found {
		b = &bucket{tokens: l.Burst, at: now}
		l.buckets[key] = b
	}
	b.tokens, b.at = l.level(b, now), now
	if b.tokens >= cost {
		b.tokens -= cost
		return true, 0
	}
	if l.Rate <= 0 {
		return false, time.Duration(1<<63 - 1)
	}
	return false, time.Duration((cost - b.tokens) / l.Rate * float64(time.Second))
}

// level is b's tokens at now: refilled since its last use, at most Burst.
func (l *Limiter) level(b *bucket, now time.Time) float64 {
	return min(l.Burst, b.tokens+now.Sub(b.at).Seconds()*l.Rate)
}

// prune drops the buckets that are full: a new bucket starts full anyway.
func (l *Limiter) prune(now time.Time) {
	for k, b := range l.buckets {
		if l.level(b, now) >= l.Burst {
			delete(l.buckets, k)
		}
	}
}

func (l *Limiter) now() time.Time {
	if l.Now != nil {
		return l.Now()
	}
	return time.Now()
}
