package power

import (
	"errors"
	"io/fs"
	"path"
	"strings"

	"github.com/telperiontech/telperion/apps/switchyard/internal/machines"
)

// readSysfs reads Linux's /sys/class/power_supply, one directory per supply:
//
//	type    Battery, Mains, USB, ...
//	online  1 while a Mains or USB supply feeds the machine
//	status  of a battery: Discharging, Charging, Full, Not charging
//	scope   Device for the battery of a mouse or headset, which is ignored
//
// A machine without a battery (or without the directory: a VM) runs on AC. One
// with a battery runs on it when no supply is online and the battery drains or
// all known supplies are offline.
func readSysfs(root fs.FS) (machines.Power, error) {
	supplies, err := fs.ReadDir(root, ".")
	if errors.Is(err, fs.ErrNotExist) {
		return ac, nil
	}
	if err != nil {
		return unknown, err
	}
	var batteries, draining, chargers, online int
	for _, s := range supplies {
		read := func(attribute string) string {
			b, _ := fs.ReadFile(root, path.Join(s.Name(), attribute)) // absent: ""
			return strings.TrimSpace(string(b))
		}
		switch {
		case read("scope") == "Device":
		case read("type") == "Battery":
			batteries++
			draining += count(read("status") == "Discharging")
		default:
			chargers++
			online += count(read("online") == "1")
		}
	}
	if batteries == 0 || online > 0 {
		return ac, nil
	}
	if draining > 0 || chargers > 0 {
		return battery, nil
	}
	return ac, nil // a battery that charges or is full, on a supply Linux does not list
}

func count(b bool) int {
	if b {
		return 1
	}
	return 0
}
