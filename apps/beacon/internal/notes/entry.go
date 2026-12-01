package notes

import (
	"regexp"
	"strconv"
	"strings"

	"github.com/telperiontech/telperion/apps/beacon/internal/adapter"
)

// Entry is one commit as a line of the notes.
type Entry struct {
	SHA      string
	Type     string // the Conventional Commits type, e.g. feat; "" for another message
	Scope    string
	Subject  string // the subject without type, scope and pull request
	Breaking bool
	PR       int // from a "(#123)" at the end of the subject; 0 if none
}

var (
	header   = regexp.MustCompile(`^([A-Za-z]+)(?:\(([^)]*)\))?(!)?:\s+(.+)$`)
	prSuffix = regexp.MustCompile(`\s*\(#(\d+)\)$`)
	breaking = regexp.MustCompile(`(?m)^BREAKING[ -]CHANGE:`)
	merge    = regexp.MustCompile(`^Merge (pull request|branch|remote-tracking branch) `)
)

// Parse reads a commit message. false: a merge commit, left out of the notes
// (its changes are the commits it merges).
func Parse(c adapter.Commit) (Entry, bool) {
	subject, body, _ := strings.Cut(strings.ReplaceAll(c.Message, "\r\n", "\n"), "\n")
	subject = strings.TrimSpace(subject)
	if merge.MatchString(subject) {
		return Entry{}, false
	}
	e := Entry{SHA: c.SHA, Subject: subject, Breaking: breaking.MatchString(body)}
	if m := prSuffix.FindStringSubmatch(e.Subject); m != nil {
		e.PR, _ = strconv.Atoi(m[1])
		e.Subject = strings.TrimSpace(strings.TrimSuffix(e.Subject, m[0]))
	}
	if m := header.FindStringSubmatch(e.Subject); m != nil {
		e.Type, e.Scope, e.Subject = strings.ToLower(m[1]), m[2], m[4]
		e.Breaking = e.Breaking || m[3] == "!"
	}
	return e, true
}

// scopes are the packages or areas the scope names, e.g. "ng-ui, beacon".
func (e Entry) scopes() []string {
	var out []string
	for s := range strings.SplitSeq(e.Scope, ",") {
		if s = strings.TrimSpace(s); s != "" {
			out = append(out, s)
		}
	}
	return out
}
