package coolify

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"regexp"
	"strings"

	"github.com/telperiontech/telperion/apps/beacon/internal/catalog"
	"github.com/telperiontech/telperion/apps/beacon/internal/model"
)

// deployment is one entry of an application's deployment history
// (GET /deployments/applications/{uuid}, GET /deployments/{uuid}).
//
// Checked against Coolify 4.7.10: the record's docker_registry_image_tag is
// null and its commit is "HEAD" for a Docker image application, so the
// version is read from its first log line, "Starting deployment of
// <image>:<tag> to <server>.". The tag field is used when Coolify fills it.
type deployment struct {
	UUID     string `json:"deployment_uuid"`
	Status   string `json:"status"` // queued, in_progress, finished, failed, cancelled-by-user, ...
	ImageTag string `json:"docker_registry_image_tag"`
	Logs     string `json:"logs"` // a JSON array of {output, type, timestamp, ...}
	Path     string `json:"deployment_url"`
}

// startLine is the log line that names the image a deployment starts.
var startLine = regexp.MustCompile(`^Starting deployment of (\S+) to `)

// version is the version the deployment deploys; "" when it does not say.
func (dep deployment) version() string {
	if dep.ImageTag != "" {
		return strings.TrimPrefix(dep.ImageTag, "v")
	}
	var lines []struct {
		Output string `json:"output"`
	}
	if json.Unmarshal([]byte(dep.Logs), &lines) != nil {
		return ""
	}
	for _, l := range lines {
		if m := startLine.FindStringSubmatch(l.Output); m != nil {
			ref := m[1]
			if i := strings.LastIndex(ref, ":"); i > strings.LastIndex(ref, "/") {
				return strings.TrimPrefix(ref[i+1:], "v")
			}
			return ""
		}
	}
	return ""
}

// state is the deployment's status as a state: queued and in_progress are
// pending, finished is ok; failed, cancelled and skipped (Coolify decided not
// to deploy) are failed: the version does not run, the old container stays.
func (dep deployment) state() model.State {
	switch dep.Status {
	case "finished":
		return model.OK
	case "failed", "cancelled-by-user", "cancelled", "skipped":
		return model.Failed
	}
	return model.Pending
}

// rollout is what runs on an application: the version of its newest finished
// deployment, and the newest ended deployment when it did not finish after
// that (Coolify rolled it back).
type rollout struct {
	App     application
	Running string      // the version that runs
	Failed  *deployment // nil when the newest ended deployment finished
}

// History is read in pages of historyPage, newest first, up to historyDepth
// deployments: a page carries every deployment's full log.
const (
	historyPage  = 3
	historyDepth = 30
)

// rollout reads the application and its deployment history. An application
// without a finished deployment in its history runs its configured tag.
func (rt Runtime) rollout(ctx context.Context, d catalog.Deploy) (rollout, error) {
	app, err := rt.app(ctx, d)
	if err != nil {
		return rollout{}, err
	}
	ro := rollout{App: app}
	for skip := 0; skip < historyDepth && ro.Running == ""; skip += historyPage {
		var page struct {
			Deployments []deployment `json:"deployments"`
		}
		path := fmt.Sprintf("/deployments/applications/%s?skip=%d&take=%d", url.PathEscape(d.Coolify.App), skip, historyPage)
		if err := rt.call(ctx, d, http.MethodGet, path, nil, &page); err != nil {
			return rollout{}, err
		}
		for _, dep := range page.Deployments {
			switch dep.state() {
			case model.OK:
				ro.Running = dep.version()
			case model.Failed:
				if ro.Failed == nil {
					ro.Failed = &dep
				}
			}
			if ro.Running != "" {
				break
			}
		}
		if len(page.Deployments) < historyPage {
			break
		}
	}
	if ro.Running == "" {
		ro.Running = strings.TrimPrefix(app.ImageTag, "v")
	}
	return ro, nil
}
