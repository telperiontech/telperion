package githubapp

import (
	"context"
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/rsa"
	"crypto/x509"
	"encoding/pem"
	"reflect"
	"testing"
	"time"

	"github.com/telperiontech/telperion/libs/go-kit/httpclient"
)

var read = Scope{Permissions: map[string]string{"metadata": "read", "actions": "read"}}

func TestTokenIsCachedPerScope(t *testing.T) {
	f, app := newFake(t)
	ctx := context.Background()
	oneRepo := Scope{Permissions: read.Permissions, Repositories: []string{"app"}}
	got := map[string]bool{}
	for range 3 {
		for _, s := range []Scope{read, oneRepo} {
			tok, err := app.Token(ctx, 42, s)
			if err != nil {
				t.Fatal(err)
			}
			got[tok] = true
		}
	}
	if len(got) != 2 || !reflect.DeepEqual(f.minted, []Scope{read, oneRepo}) {
		t.Errorf("tokens %v, minted %+v, want one per scope", got, f.minted)
	}
	if _, err := app.Token(ctx, 43, read); err != nil || len(f.minted) != 3 {
		t.Errorf("another installation: %v, minted %d, want its own token", err, len(f.minted))
	}
}

func TestTokenIsRefreshedBeforeExpiry(t *testing.T) {
	f, app := newFake(t)
	start := time.Now()
	for _, step := range []struct {
		after time.Duration
		mints int
	}{{0, 1}, {54 * time.Minute, 1}, {56 * time.Minute, 2}} {
		app.now = func() time.Time { return start.Add(step.after) }
		if _, err := app.Token(context.Background(), 42, read); err != nil {
			t.Fatal(err)
		}
		if len(f.minted) != step.mints {
			t.Errorf("after %v: minted %d, want %d", step.after, len(f.minted), step.mints)
		}
	}
}

func TestTokenRefused(t *testing.T) {
	_, app := newFake(t)
	_, err := app.Token(context.Background(), 42, Scope{Permissions: map[string]string{"administration": "write"}})
	if !httpclient.IsStatus(err, 422) {
		t.Errorf("err = %v, want the 422", err)
	}
}

func TestInstallationIDIsForgottenWhenGone(t *testing.T) {
	f, app := newFake(t)
	ctx := context.Background()
	lookup := func(want int) {
		t.Helper()
		if id, err := app.InstallationID(ctx, "acme/app"); err != nil || id != 42 || f.lookups != want {
			t.Fatalf("id = %d %v after %d lookups, want 42 after %d", id, err, f.lookups, want)
		}
	}
	lookup(1)
	lookup(1)
	f.gone = true
	if _, err := app.Token(ctx, 42, read); !httpclient.IsStatus(err, 404) {
		t.Fatalf("err = %v, want the 404", err)
	}
	lookup(2)
}

func TestParseRSAKey(t *testing.T) {
	key, err := rsa.GenerateKey(rand.Reader, 2048)
	if err != nil {
		t.Fatal(err)
	}
	ec, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	if err != nil {
		t.Fatal(err)
	}
	pkcs8 := func(k any) []byte {
		b, err := x509.MarshalPKCS8PrivateKey(k)
		if err != nil {
			t.Fatal(err)
		}
		return pem.EncodeToMemory(&pem.Block{Type: "PRIVATE KEY", Bytes: b})
	}
	pkcs1 := pem.EncodeToMemory(&pem.Block{Type: "RSA PRIVATE KEY", Bytes: x509.MarshalPKCS1PrivateKey(key)})
	for name, b := range map[string][]byte{"PKCS#1": pkcs1, "PKCS#8": pkcs8(key)} {
		if k, err := ParseRSAKey(b); err != nil || !k.Equal(key) {
			t.Errorf("%s: %v", name, err)
		}
	}
	for name, b := range map[string][]byte{"text": []byte("nope"), "EC key": pkcs8(ec)} {
		if _, err := ParseRSAKey(b); err == nil {
			t.Errorf("%s was accepted", name)
		}
	}
}
