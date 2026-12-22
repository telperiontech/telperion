package power

import (
	"fmt"
	"strings"

	"github.com/telperiontech/telperion/apps/switchyard/internal/machines"
)

// parsePmset reads the first line of `pmset -g batt`, which every Mac prints,
// with or without a battery: Now drawing from 'AC Power'. A UPS that a desktop
// runs on is a battery too.
func parsePmset(out string) (machines.Power, error) {
	line, _, _ := strings.Cut(out, "\n")
	switch {
	case strings.Contains(line, "'AC Power'"):
		return ac, nil
	case strings.Contains(line, "'Battery Power'"), strings.Contains(line, "'UPS Power'"):
		return battery, nil
	}
	return unknown, fmt.Errorf("pmset: unexpected output %q", line)
}
