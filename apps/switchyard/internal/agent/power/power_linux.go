package power

import (
	"context"
	"os"

	"github.com/telperiontech/telperion/apps/switchyard/internal/machines"
)

// Read reads sysfs, which a container sees as well.
func Read(context.Context) (machines.Power, error) {
	return readSysfs(os.DirFS("/sys/class/power_supply"))
}
