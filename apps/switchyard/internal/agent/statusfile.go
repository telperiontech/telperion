package agent

import (
	"encoding/json"
	"os"
	"time"

	"github.com/telperiontech/telperion/apps/switchyard/internal/machines"
)

// StatusFile is where the agent keeps the machine's status for runner-route, in
// the form the server answers it. A web server on the machine serves it as the
// address that is asked while the server is down.
type StatusFile string

// Write replaces the file by a rename, so a reader never sees half of one.
func (f StatusFile) Write(at time.Time, rep machines.Report) error {
	// The server checks the labels a machine reports; here the machine speaks for itself.
	b, err := json.Marshal(rep.Status(at, func(string) bool { return true }))
	if err != nil {
		return err
	}
	// Always the same name, or the log would show every failure as a new one.
	tmp := string(f) + ".tmp"
	_ = os.Remove(tmp) // left by a crash
	file, err := os.OpenFile(tmp, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0o644)
	if err != nil {
		return err
	}
	_, err = file.Write(append(b, '\n'))
	if err == nil {
		err = file.Chmod(0o644) // whatever the umask: the web server is another user
	}
	if closed := file.Close(); err == nil {
		err = closed
	}
	if err == nil {
		err = os.Rename(tmp, string(f))
	}
	if err != nil {
		_ = os.Remove(tmp)
	}
	return err
}
