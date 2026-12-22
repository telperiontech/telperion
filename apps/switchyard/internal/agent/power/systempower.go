package power

import (
	"fmt"

	"github.com/telperiontech/telperion/apps/switchyard/internal/machines"
)

// systemPowerStatus is Windows' SYSTEM_POWER_STATUS.
type systemPowerStatus struct {
	ACLineStatus        byte // 0 offline, 1 online, 255 unknown
	BatteryFlag         byte // bit 7 (128): no battery; 255: unknown
	BatteryLifePercent  byte
	SystemStatusFlag    byte
	BatteryLifeTime     uint32
	BatteryFullLifeTime uint32
}

func (s systemPowerStatus) power() (machines.Power, error) {
	switch {
	case s.ACLineStatus == 1, s.BatteryFlag != 255 && s.BatteryFlag&128 != 0:
		return ac, nil
	case s.ACLineStatus == 0:
		return battery, nil
	}
	return unknown, fmt.Errorf("Windows does not know the power source (ACLineStatus %d, BatteryFlag %d)", s.ACLineStatus, s.BatteryFlag)
}
