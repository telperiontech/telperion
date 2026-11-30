// Package remote calls Beacon's automation API (/api/v1): the error answers
// and their decoding, shared by the MCP tools (in-process) and the CLI client
// (over HTTP).
package remote

import (
	"encoding/json"
	"fmt"
	"strings"
	"time"
)

// Error is an error answer of the API: {"error", "code"}, with the refusals
// and the current preview of a start that did not start.
type Error struct {
	Status   int             `json:"-"`
	Message  string          `json:"error"`
	Code     string          `json:"code"`
	Refusals []string        `json:"refusals,omitempty"`
	Preview  json.RawMessage `json:"preview,omitempty"`
	// RetryAfter is how long to wait after a rate_limited answer.
	RetryAfter time.Duration `json:"-"`
}

func (e *Error) Error() string {
	return fmt.Sprintf("%s (%s)", e.Message, e.Code)
}

// Decode reads an answer: a 2xx body into out (when not nil; a *string takes
// a text answer such as Markdown as it is), any other status as an *Error.
func Decode(status int, b []byte, out any) error {
	if status >= 300 {
		e := &Error{Status: status}
		if json.Unmarshal(b, e) != nil || e.Message == "" {
			e.Message = strings.TrimSpace(string(b))
		}
		return e
	}
	switch o := out.(type) {
	case nil:
		return nil
	case *string:
		*o = string(b)
		return nil
	}
	if len(b) == 0 {
		return nil
	}
	return json.Unmarshal(b, out)
}
