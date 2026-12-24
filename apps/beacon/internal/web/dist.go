//go:build !noui

package web

import "embed"

// dist is the built UI (ui/ → nx build beacon-ui). The Dockerfile copies it in
// before compiling; locally, build beacon-ui first.
//
//go:embed all:dist
var dist embed.FS
