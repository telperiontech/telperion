package githubapp

import (
	"crypto"
	"crypto/rand"
	"crypto/rsa"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/telperiontech/telperion/libs/go-kit/httpclient"
)

// fake is a GitHub with one App, installed twice: 42 covers acme/app and
// acme/lib, 43 covers alice/site.
type fake struct {
	*http.ServeMux
	key     *rsa.PrivateKey
	expires time.Time // of the tokens it mints
	minted  []Scope
	lookups int
	gone    bool // installation 42 was uninstalled
}

func newFake(t *testing.T) (*fake, *App) {
	t.Helper()
	key, err := rsa.GenerateKey(rand.Reader, 2048)
	if err != nil {
		t.Fatal(err)
	}
	f := &fake{ServeMux: http.NewServeMux(), key: key, expires: time.Now().Add(time.Hour)}
	f.HandleFunc("GET /repos/acme/{name}/installation", f.asApp(func(w http.ResponseWriter, r *http.Request) {
		f.lookups++
		_, _ = w.Write([]byte(`{"id": 42}`))
	}))
	f.HandleFunc("POST /app/installations/{id}/access_tokens", f.asApp(func(w http.ResponseWriter, r *http.Request) {
		if f.gone {
			http.NotFound(w, r)
			return
		}
		var s Scope
		_ = json.NewDecoder(r.Body).Decode(&s)
		if s.Permissions["administration"] != "" {
			http.Error(w, "not granted", http.StatusUnprocessableEntity)
			return
		}
		f.minted = append(f.minted, s)
		_ = json.NewEncoder(w).Encode(map[string]any{
			"token": fmt.Sprintf("ghs_%s_%d", r.PathValue("id"), len(f.minted)), "expires_at": f.expires,
		})
	}))
	srv := httptest.NewServer(f)
	t.Cleanup(srv.Close)
	return f, New(API{Client: httpclient.New("test", 5*time.Second), URL: srv.URL}, 7, key)
}

// asApp lets only requests with a JWT of the App through.
func (f *fake) asApp(h http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if err := f.checkJWT(strings.TrimPrefix(r.Header.Get("Authorization"), "Bearer ")); err != nil {
			http.Error(w, err.Error(), http.StatusUnauthorized)
			return
		}
		h(w, r)
	}
}

func (f *fake) checkJWT(jwt string) error {
	parts := strings.Split(jwt, ".")
	if len(parts) != 3 {
		return fmt.Errorf("not a JWT")
	}
	sig, err := base64.RawURLEncoding.DecodeString(parts[2])
	if err != nil {
		return err
	}
	sum := sha256.Sum256([]byte(parts[0] + "." + parts[1]))
	if err := rsa.VerifyPKCS1v15(&f.key.PublicKey, crypto.SHA256, sum[:], sig); err != nil {
		return err
	}
	b, err := base64.RawURLEncoding.DecodeString(parts[1])
	if err != nil {
		return err
	}
	var c struct {
		Iss      string
		Iat, Exp int64
	}
	if err := json.Unmarshal(b, &c); err != nil {
		return err
	}
	if c.Iss != "7" || c.Exp-c.Iat > 600 {
		return fmt.Errorf("claims %s", b)
	}
	return nil
}
