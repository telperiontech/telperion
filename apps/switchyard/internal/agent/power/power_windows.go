package power

import (
	"context"
	"fmt"
	"syscall"
	"unsafe"

	"github.com/telperiontech/telperion/apps/switchyard/internal/machines"
)

var getSystemPowerStatus = syscall.NewLazyDLL("kernel32.dll").NewProc("GetSystemPowerStatus")

// Read calls GetSystemPowerStatus.
func Read(context.Context) (machines.Power, error) {
	var s systemPowerStatus
	if ok, _, err := getSystemPowerStatus.Call(uintptr(unsafe.Pointer(&s))); ok == 0 {
		return unknown, fmt.Errorf("GetSystemPowerStatus: %w", err)
	}
	return s.power()
}
