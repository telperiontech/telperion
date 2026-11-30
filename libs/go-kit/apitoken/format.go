// Package apitoken is bearer tokens for machine clients (scripts, CI jobs, AI
// sessions): a prefixed random format that secret scanners can recognise, a
// hash to store instead of the token, and a guard that authenticates requests
// and carries the caller and its audit actor in the context.
package apitoken

import (
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base32"
	"strings"
)

// Format is a token format: Prefix (e.g. "bcn_") before 32 random bytes in
// lower-case base32 without padding (52 characters).
type Format struct {
	Prefix string
}

// Token is a newly issued token. Secret is shown to its owner once; only Hash
// is stored, with Hint to tell tokens apart.
type Token struct {
	Secret string
	Hint   string
	Hash   Hash
}

// Hash is the SHA-256 of a token. A token is 256 random bits, so a fast hash
// is enough: there is nothing to guess that a slow hash would protect.
type Hash [sha256.Size]byte

const (
	randomBytes = 32
	hintLen     = 8
)

var encoding = base32.StdEncoding.WithPadding(base32.NoPadding)

// New issues a token.
func (f Format) New() (Token, error) {
	b := make([]byte, randomBytes)
	if _, err := rand.Read(b); err != nil {
		return Token{}, err
	}
	s := f.Prefix + strings.ToLower(encoding.EncodeToString(b))
	return Token{Secret: s, Hint: f.Hint(s), Hash: HashOf(s)}, nil
}

// Valid reports whether s has the format's shape. It says nothing about
// whether the token exists.
func (f Format) Valid(s string) bool {
	body, ok := strings.CutPrefix(s, f.Prefix)
	if !ok || len(body) != encoding.EncodedLen(randomBytes) {
		return false
	}
	_, err := encoding.DecodeString(strings.ToUpper(body))
	return err == nil
}

// Hint is the first characters after the prefix: enough to tell tokens apart
// in a list, far too few to guess the rest.
func (f Format) Hint(s string) string {
	body := strings.TrimPrefix(s, f.Prefix)
	return body[:min(hintLen, len(body))]
}

// HashOf hashes a token.
func HashOf(s string) Hash { return sha256.Sum256([]byte(s)) }

// Equal compares two hashes in constant time.
func (h Hash) Equal(o Hash) bool { return subtle.ConstantTimeCompare(h[:], o[:]) == 1 }
