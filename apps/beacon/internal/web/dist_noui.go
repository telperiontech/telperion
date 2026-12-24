//go:build noui

package web

import "embed"

// dist is empty with -tags noui: the CLI client compiles without a UI build,
// and a server started from it answers 404 for the UI.
var dist embed.FS
