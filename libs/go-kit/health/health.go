// Package health implements a service's /healthz endpoint and the healthcheck
// subcommand that distroless images use for HEALTHCHECK (no curl there).
package health

import (
	"context"
	"net"
	"net/http"
	"time"
)

// Handler answers 200 "ok" while ping succeeds (nil ping: always) and 503
// otherwise.
func Handler(ping func(context.Context) error) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if ping != nil {
			if err := ping(r.Context()); err != nil {
				http.Error(w, "unhealthy", http.StatusServiceUnavailable)
				return
			}
		}
		_, _ = w.Write([]byte("ok\n"))
	})
}

// Check asks /healthz of the listener at addr and returns the exit code for
// the healthcheck subcommand: 0 healthy, 1 otherwise.
func Check(addr string) int {
	url, err := URL(addr)
	if err != nil {
		return 1
	}
	c := http.Client{Timeout: 3 * time.Second}
	resp, err := c.Get(url)
	if err != nil {
		return 1
	}
	resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return 1
	}
	return 0
}

// URL is the /healthz address Check asks for the listener at addr. A listener
// on every interface (":7600", "0.0.0.0:7600", "[::]:7600") is asked on
// 127.0.0.1, one bound to a single address on that address.
func URL(addr string) (string, error) {
	host, port, err := net.SplitHostPort(addr)
	if err != nil {
		return "", err
	}
	if ip := net.ParseIP(host); host == "" || ip != nil && ip.IsUnspecified() {
		host = "127.0.0.1"
	}
	return "http://" + net.JoinHostPort(host, port) + "/healthz", nil
}
