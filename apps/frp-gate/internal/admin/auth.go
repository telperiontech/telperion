package admin

import (
	"net/http"

	"github.com/telperiontech/telperion/libs/go-kit/session"
)

// cookieName is the admin session cookie (go-kit session, signed with the
// stored admin_session_key, valid for 12 hours).
const cookieName = "frp_gate_session"

// auth guards the UI and the API with the single admin password.
type auth struct {
	ui  *session.Auth // session cookie only
	api *session.Auth // session cookie or HTTP Basic (any user name)
}

func newAuth(password string, key []byte) auth {
	ui := session.Auth{Password: password, Key: key, Cookie: cookieName}
	api := ui
	api.AllowBasic = true
	return auth{ui: &ui, api: &api}
}

// requireUI redirects to the login page without a valid session.
func (a auth) requireUI(next http.Handler) http.Handler {
	return a.ui.Require(next, http.RedirectHandler("/login", http.StatusSeeOther))
}

// requireAPI accepts HTTP Basic auth (any user name, the admin password) or
// a UI session cookie.
func (a auth) requireAPI(next http.Handler) http.Handler {
	return a.api.Require(next, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("WWW-Authenticate", `Basic realm="frp-gate"`)
		writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "unauthorized"})
	}))
}
