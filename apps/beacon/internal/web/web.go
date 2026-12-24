// Package web serves the Angular UI, built into dist/ and embedded in the binary.
package web

import (
	"io/fs"
	"net/http"

	"github.com/telperiontech/telperion/libs/go-kit/spa"
)

// Handler serves the embedded UI.
func Handler() http.Handler {
	files, err := fs.Sub(dist, "dist")
	if err != nil {
		panic(err) // "dist" is a literal embedded directory
	}
	return spa.Handler(files)
}
