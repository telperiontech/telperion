package github

import (
	"errors"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/telperiontech/telperion/libs/go-kit/httpclient"
)

// limitPause is how long to wait when GitHub does not say, as its docs ask.
const limitPause = time.Minute

// Limited says whether err is GitHub's rate limit, and when to go on.
func Limited(err error, now time.Time) (until time.Time, limited bool) {
	var se *httpclient.StatusError
	if !errors.As(err, &se) || (se.Code != http.StatusForbidden && se.Code != http.StatusTooManyRequests) {
		return time.Time{}, false
	}
	if s, err := strconv.Atoi(se.Header.Get("Retry-After")); err == nil && s >= 0 {
		return now.Add(time.Duration(s) * time.Second), true
	}
	if reset, err := strconv.ParseInt(se.Header.Get("X-RateLimit-Reset"), 10, 64); err == nil && se.Header.Get("X-RateLimit-Remaining") == "0" {
		return time.Unix(reset, 0), true
	}
	// A 403 without these is a missing permission, unless it says otherwise.
	return now.Add(limitPause), se.Code == http.StatusTooManyRequests || strings.Contains(strings.ToLower(se.Body), "rate limit")
}

// Refused says whether GitHub did not accept the token, or gave none: the
// installation was suspended or removed since Repos found it.
func Refused(err error) bool {
	var se *httpclient.StatusError
	return errors.As(err, &se) && (se.Code == http.StatusUnauthorized ||
		se.Code < http.StatusInternalServerError && strings.HasSuffix(se.URL, "/access_tokens"))
}

// Gone says whether what was asked for does not exist, or not for this App.
func Gone(err error) bool { return httpclient.IsStatus(err, http.StatusNotFound, http.StatusGone) }

// NotModified says whether a conditional read found nothing new.
func NotModified(err error) bool { return errors.Is(err, httpclient.ErrNotModified) }
