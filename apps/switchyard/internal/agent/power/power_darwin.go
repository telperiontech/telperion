package power

import (
	"context"
	"fmt"
	"os/exec"

	"github.com/telperiontech/telperion/apps/switchyard/internal/machines"
)

// Read asks pmset, by its full path: a launchd job has a short PATH.
func Read(ctx context.Context) (machines.Power, error) {
	out, err := exec.CommandContext(ctx, "/usr/bin/pmset", "-g", "batt").Output()
	if err != nil {
		return unknown, fmt.Errorf("pmset: %w", err)
	}
	return parsePmset(string(out))
}
