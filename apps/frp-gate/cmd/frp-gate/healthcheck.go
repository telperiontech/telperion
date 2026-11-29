package main

import (
	"os"

	"github.com/telperiontech/telperion/apps/frp-gate/internal/config"
	"github.com/telperiontech/telperion/libs/go-kit/health"
)

// healthcheck is used by the image's HEALTHCHECK (no curl in distroless).
func healthcheck() int {
	return health.Check(config.InternalAddr(os.Getenv))
}
