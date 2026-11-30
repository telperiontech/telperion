package report

import (
	"strings"

	"github.com/telperiontech/telperion/apps/beacon/internal/remote"
)

// Error is an API error answer: its code and message, the refusals and, when
// a start did not start, the current preview.
func Error(e *remote.Error) string {
	var b strings.Builder
	b.WriteString("Beacon answered " + e.Code + ": " + e.Message)
	for _, r := range e.Refusals {
		b.WriteString("\n- " + r)
	}
	if p, ok := PreviewOf(e.Preview); ok {
		b.WriteString("\n\nThe current preview:\n" + Preview(p, nil))
	}
	return b.String()
}
