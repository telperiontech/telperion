package githubactions

import (
	"context"
	"errors"
	"io"
	"net/http"
	"strconv"
	"strings"

	"github.com/telperiontech/telperion/apps/beacon/internal/adapter"
	"github.com/telperiontech/telperion/apps/beacon/internal/adapter/githubapi"
	"github.com/telperiontech/telperion/apps/beacon/internal/catalog"
	"github.com/telperiontech/telperion/libs/go-kit/httpclient"
)

var _ adapter.LogReader = CI{}

// JobLog streams a job's log. GitHub answers /actions/jobs/{id}/logs with a
// redirect to a short-lived signed blob URL; Beacon reads the redirect
// itself and fetches the blob without the token. The blob exists only once
// the job has finished (a running job's log grows there in blocks of about
// 2 MB, if at all). It honours "bytes=N-" ranges but not suffix ranges
// ("bytes=-N"), so a tail first asks the blob for one byte to learn the
// size. Only the redirect counts against GitHub's rate limit.
func (c CI) JobLog(ctx context.Context, pkg catalog.Package, job string, tail int64, read func(adapter.LogPart) error) error {
	if pkg.CI == nil || pkg.CI.GitHubActions == nil {
		return errors.New("the package's CI is not GitHub Actions")
	}
	if _, err := strconv.ParseInt(job, 10, 64); err != nil {
		return errors.New("not a GitHub Actions job id: " + job)
	}
	blob, err := c.API.Location(ctx, githubapi.Call{Repo: pkg.Repo.GitHub, Path: "/actions/jobs/" + job + "/logs"})
	if err != nil {
		return noLog(err)
	}
	from := int64(0)
	if tail > 0 {
		size, err := c.blobSize(ctx, blob)
		if err != nil {
			return err
		}
		from = max(0, size-tail)
	}
	h := http.Header{}
	if from > 0 {
		h.Set("Range", "bytes="+strconv.FormatInt(from, 10)+"-")
	}
	err = c.API.Client.Do(ctx, httpclient.Request{URL: blob, Header: h}, func(resp *http.Response) error {
		start, size := partOf(resp)
		return read(adapter.LogPart{Start: start, Size: size, Body: resp.Body})
	})
	return noLog(err)
}

// blobSize asks the blob for its first byte and reads its size from the
// answer.
func (c CI) blobSize(ctx context.Context, blob string) (int64, error) {
	h := http.Header{}
	h.Set("Range", "bytes=0-0")
	var size int64
	err := c.API.Client.Do(ctx, httpclient.Request{URL: blob, Header: h}, func(resp *http.Response) error {
		_, size = partOf(resp)
		_, err := io.Copy(io.Discard, resp.Body)
		return err
	})
	if httpclient.IsStatus(err, http.StatusRequestedRangeNotSatisfiable) {
		return 0, nil // an empty log
	}
	return size, noLog(err)
}

// partOf reads where an answer starts and the whole size: from
// Content-Range ("bytes 100-199/2000") for a part, Content-Length otherwise.
func partOf(resp *http.Response) (start, size int64) {
	if cr := resp.Header.Get("Content-Range"); resp.StatusCode == http.StatusPartialContent && cr != "" {
		spec, total, ok := strings.Cut(strings.TrimPrefix(cr, "bytes "), "/")
		first, _, _ := strings.Cut(spec, "-")
		start, _ = strconv.ParseInt(first, 10, 64)
		if ok {
			size, _ = strconv.ParseInt(total, 10, 64)
		}
		return start, size
	}
	return 0, max(resp.ContentLength, 0)
}

// noLog: GitHub has no log for a job that has not finished (the blob is
// missing) or whose log has expired (gone).
func noLog(err error) error {
	if httpclient.IsStatus(err, http.StatusNotFound, http.StatusGone) {
		return adapter.ErrNoLog
	}
	return err
}
