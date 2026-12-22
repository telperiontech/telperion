# go-kit

Shared Go packages of this repo's small self-hosted services: Beacon and frp-gate.

It is not published as a separate module: consumers in this repo use it through a `replace` in
their `go.mod`, and their Dockerfiles copy `libs/go-kit` from the repo root (the `workspace` build
context).

```go
require github.com/telperiontech/telperion/libs/go-kit v0.0.0
replace github.com/telperiontech/telperion/libs/go-kit => ../../libs/go-kit
```

| Package | What |
| --- | --- |
| `envx` | `Or(getenv, key, def)`; `Secret(getenv, NAME)` reads `NAME` or the file in `NAME_FILE` (Docker secrets) |
| `httpserver` | `New(addr, h)` with conservative timeouts; `Run(ctx, grace, servers...)` serves several listeners and shuts them down together |
| `health` | `Handler(ping)` for `/healthz`; `Check(addr)` for a `healthcheck` subcommand in distroless images (asks 127.0.0.1 for a listener on every interface, else the listener's own address) |
| `session` | One admin password: constant-time check, HMAC-signed expiring cookies (`HttpOnly`, `SameSite=Strict`, `Secure` behind HTTPS), a delay after a wrong password, optional HTTP Basic |
| `sqlitex` | Pure-Go SQLite: WAL, one connection, `BEGIN IMMEDIATE` with a busy timeout, migrations by `user_version`, `VACUUM INTO` backups (also to stdout), `Querier` (what `*sql.DB` and `*sql.Tx` share), `Secret` (a random value kept in a `settings` table, e.g. a session signing key) |
| `promtext` | The Prometheus text format without a client library |
| `audit` | Who performs an action, carried in a `context.Context` |
| `spa` | Serves a single-page app from an `fs.FS`: hashed files cached forever, client routes get `index.html`, no directory listings |
| `apitoken` | Bearer tokens for machine clients: a prefixed random format (e.g. `bcn_...`) that secret scanners recognise, the SHA-256 to store instead of the token, a hint to tell tokens apart, and `Guard[P]`, which authenticates a request and puts the caller and its audit actor in the context |
| `httpclient` | A client for polling other services' APIs: conditional requests by `ETag` (`ErrNotModified`), a rate-limit `Budget` per host or key whose `Stretch` lengthens poll intervals as the limit runs low, bounded bodies, errors without credentials |
| `githubapp` | GitHub as a GitHub App: `App.Token` mints installation tokens for a `Scope` (permissions, repos), cached and refreshed before expiry; `Installations`, `Repositories` and `InstallationID`; `API.Do` for REST calls through `httpclient` |
| `ratelimit` | A token bucket per key (caller, remote address) in memory; buckets that filled up again are dropped |

Pair `session` with `http.CrossOriginProtection` for CSRF.

## Development

`nx test go-kit` runs `go vet` and `go test` in Docker. The test stages of Beacon and frp-gate run them too.

## Support this project

If this library helps you, please consider [sponsoring Telperion on GitHub](https://github.com/sponsors/telperiontech).

## License

[Apache-2.0](LICENSE)
