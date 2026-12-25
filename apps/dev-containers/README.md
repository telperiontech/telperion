# Dev Containers

Runs the dev servers of a pnpm workspace in Docker, isolated from the machine you work on. Code that gets in through a dev
server (a hole in it, an infected package) stays in that app's container and does not run as you, with your files, tokens
and browser profile in reach. The work itself stays the same: the terminal with its keyboard shortcuts, live reload,
breakpoints, worktrees side by side.

Everything is one image: the toolchain, the firewall, the source mirror and the CLI. A project commits two files, a
bootstrap file that names the image by its digest and a `dev-containers.json`. Nothing from npm runs on the host, and the
containers and the CLI always fit each other.

It needs Docker with Compose (Engine 26+, for volume subpaths), Node 22+ and git on the host. On Linux the checkout
must be readable for uid 1000, the user of the containers: as that user, or with read access for others. It is not related to the
`devcontainer.json` standard, where the editor moves into the container; here only the dev servers do.

## Commands

```bash
node .workspace/dev.mjs run <app> [script]   # one app in this terminal; Ctrl+C stops it and only it
node .workspace/dev.mjs env                  # write the .env files from their templates
node .workspace/dev.mjs infra                # start the infrastructure: databases and the like
node .workspace/dev.mjs infra stop           # stop it; "infra reset" also deletes its data
node .workspace/dev.mjs tunnel               # make the apps and services with a subdomain public; "tunnel stop" ends it
node .workspace/dev.mjs stop [app...]        # stop this checkout's apps from another terminal
node .workspace/dev.mjs recreate [app...]    # delete the containers with their source copy and caches; the next run makes them again
node .workspace/dev.mjs clean                # delete dependency volumes and dev-containers images that no container uses any more
```

Projects put these behind package scripts, see below.

## Setting up a project

1. Copy [bootstrap/dev.mjs](bootstrap/dev.mjs) into the project (`.workspace/dev.mjs`, say; any folder below the root
   works) and fill in `IMAGE` with the line from the release's summary. **Updating is changing this line.**
2. Write `dev-containers.json` in the root of the repository:

   ```json
   {
   	"$schema": "https://raw.githubusercontent.com/telperiontech/telperion/main/apps/dev-containers/schema/dev-containers.schema.json",
   	"name": "shop",
   	"registry": { "host": "npm.example.com", "scope": "@example" },
   	"infrastructure": ".workspace/mediator/docker-compose.yml",
   	"services": { "postgres": { "ports": ["4030:5432"] } },
   	"envTemplates": ["apps/api/.env.example"],
   	"apps": {
   		"web": { "ports": [4000] },
   		"api": {
   			"ports": [4010],
   			"debugPorts": [4090],
   			"envFile": "apps/api/.env",
   			"uses": ["postgres"],
   			"egress": "public"
   		}
   	}
   }
   ```

3. Give each app a script that starts the dev server, `serve` unless the config says otherwise, and make `dev` start the
   container:

   ```json
   "dev": "node ../../.workspace/dev.mjs run web",
   "serve": "dev-container-only && ng serve --host 0.0.0.0"
   ```

   `dev-container-only` exists only in the image, so nobody starts the dev server on the host by accident. The server
   must listen on `0.0.0.0`; so must a debugger (`--inspect=0.0.0.0:4090`).
4. Check that the root `package.json` has a `packageManager` (`pnpm@<x.y.z>`) and lists the packages whose install scripts
   may run in `pnpm.onlyBuiltDependencies` (or in pnpm-workspace.yaml).
5. Check that everything the dev server writes is git-ignored or new: a file that came from the host is overwritten by
   the host's version within seconds.
6. Name what the apps use of the infrastructure ([below](#infrastructure)), and the [tunnel](#tunnel) if there is one.

`prepare` and `postinstall` scripts of the workspace's own packages do not run in the containers. If a dev server needs
what they generate, its `serve` script has to run them (`pnpm --filter @example/theme build && ng serve ...`).

## Configuration

Editors check the file against [the schema](schema/dev-containers.schema.json), and the CLI checks it against the same
one. Paths are relative to the root of the repository. The packages come from `pnpm-workspace.yaml`.

| Key | |
| --- | --- |
| `name` | Prefix of the project's containers, volumes and networks; unique on the machine |
| `registry` | A private npm registry: `host` (with a path if it has one), `scope`, and `tokenEnv`, a variable that holds the token. Without it the token is the `//<host>/:_authToken` line of `~/.npmrc`; no other line is used. |
| `infrastructure` | The Compose file that `infra` starts, as the Compose project `name` |
| `services.<service>.ports` | The ports of a service in that file, written as an app's. The first is its address. See [Infrastructure](#infrastructure). |
| `services.<service>.subdomain` | Its name in the tunnel |
| `tunnel` | `server`, `zone` and `identity`, see [Tunnel](#tunnel) |
| `envTemplates` | The templates that `env` writes `.env` files from, see [The .env files](#the-env-files) |
| `shared` | Files and folders every app needs besides its packages. The root's `package.json`, `pnpm-workspace.yaml`, `nx.json` and `tsconfig*.json` are always there. |
| `apps.<app>.paths` | The app's own packages and folders, with `*` for one level (`widgets/*`). The workspace packages they depend on are added, however deep; a folder that is read without being a dependency (texts, icons) has to be listed. Default: the workspace folder named like the app. |
| `apps.<app>.cwd` | The package whose script runs, `.` for the root. Default: the first of `paths`. |
| `apps.<app>.script` | Default `serve` |
| `apps.<app>.ports` | `4000`, or `"4001:4000"` (host:container). Always on `127.0.0.1`. The first is the app's address. |
| `apps.<app>.subdomain` | Its name, or a list of names, in the [tunnel](#tunnel). A name can have dots: `calendar.shop` |
| `apps.<app>.uses` | The `services` it connects to; needs `egress` `public` |
| `apps.<app>.debugPorts` | The same, but refused from everywhere except this machine |
| `apps.<app>.envFile` | The app's `.env`, read as Node reads it. The container gets the values, not the file. |
| `apps.<app>.env` | Variables that differ inside Docker; they win over `envFile`. No secrets: this file is committed. |
| `apps.<app>.egress` | `none` (default) or `public`, see [Isolation](#isolation) |
| `apps.<app>.memory` | Default `3g` |
| `apps.<app>.export` | `{ "from": ..., "to": ... }`, see [Exporting a build](#exporting-a-build) |

### Several packages in one container

An app can be a group: list its folders, and let the script start the watchers.

```json
"extension": { "paths": ["apps/extension", "apps/new-tab", "widgets/*"], "export": { "from": "dist/extension" } }
```

```json
"serve": "dev-container-only && pnpm --filter \"@example/extension...\" build && pnpm --parallel --filter @example/extension --filter @example/new-tab --filter \"./widgets/*\" dev"
```

They share one network, so they reach each other on `localhost`.

### Libraries that are used as built `dist`

`dist` is git-ignored, so the host's never reaches the container; it is built there and stays there. Build it first and
watch it next to the app: `pnpm --filter @example/core build && pnpm --parallel --filter @example/core --filter @example/api dev`,
with `libs/core` in the app's `paths`.

### Services that a watcher restarts

Start a service that is rebuilt and restarted with `run-service` instead of `node`. A service that is paused at a
breakpoint, or has an open SSE stream, does not end on the watcher's SIGTERM: the watcher waits forever, or the old process
stays and keeps the port (`EADDRINUSE`). `run-service <node arguments>` runs `node` with those arguments, ends it with SIGKILL
on SIGTERM and exits only after it, so the next one finds its ports free.

A Vite plugin that restarts the build spawns it in place of `process.execPath`; `child.kill()` and waiting for `exit` then
work as they are. Send SIGTERM, the default, not SIGKILL: only then does `run-service` wait for the service.

```ts
child = spawn('run-service', ['--enable-source-maps', '--inspect=0.0.0.0:4090', 'dist/main.js'], { stdio: 'inherit' });
```

Nest gets it as the program to run, and adds the arguments itself. The inner `exec` belongs there: without it nest waits for
the shell around the service, not for the service.

```json
"serve": "dev-container-only && nest start --watch --debug=0.0.0.0:4090 --exec \"exec run-service\""
```

- On Ctrl+C the service has two seconds to shut down in order. On a restart it has none: shutdown hooks do not run.
- It ends the service, not processes that the service started itself.
- Like `dev-container-only`, it exists only in the image.

### Exporting a build

`export` copies a folder from the container to the host whenever it changed and then stayed the same for a second, and once
more when the script finishes; for a browser extension that Chrome loads from the host, for example. The build may be
incomplete if a script pauses longer than that in the middle of it.

The container still cannot write to the host. A container of its own, with nothing but the app's volume (read-only) and no
network, sends the files to the CLI, and the CLI writes them. It treats them as hostile and refuses the whole build if it
has a link or a special file, an absolute path or one with `..`, characters or device names that Windows gives a meaning,
hidden files or `node_modules`, two names that differ only in case, more than 20,000 files or more than 256 MB. The target must
be git-ignored and must not be, or contain, a link. **What is in the target but not in the build is deleted.**

An exported file is still a file that code in the container made. Load it into a browser profile, do not run it.

### Infrastructure

`infra` starts the project's own Compose file: databases, a local identity provider and the like. What the apps use of it is
declared once, in `dev-containers.json`:

```json
"infrastructure": ".workspace/mediator/docker-compose.yml",
"services": {
	"idp": { "ports": ["4013:8080"], "subdomain": "idp" },
	"postgres": { "ports": ["4030:5432"] }
},
"apps": {
	"api": { "ports": [4010], "subdomain": "api", "egress": "public", "uses": ["idp", "postgres"] }
}
```

The Compose file then has the services without `ports` and without the apps' networks; the CLI adds both when it starts them.

- **An address is the same everywhere.** `localhost:4013` is the identity provider in the browser, for tools on the host and
  inside the containers of the apps that use it. An OIDC issuer has to be one address for the browser and the server, and one
  `.env` fits the container and a build that runs on the host.
- **An app reaches only what it `uses`.** Every app has a network of its own, `<name>-app-<app>`, and a service joins those of
  its users, so the apps do not reach each other. There a service also has its own name (`postgres:5432`).
- **A service is named as in the Compose file.** One with `network_mode: service:<other>` is found through that other one.

A database that an app signs in to as a superuser can run commands in its own container. Put it behind the same firewall
with this image, which `infra` passes in as `DEV_CONTAINERS_IMAGE`:

```yaml
  postgres-net:
    image: ${DEV_CONTAINERS_IMAGE:-dev-containers}
    command: confine-network
    environment: { EGRESS: none }
    user: root
    init: true
    read_only: true
    cap_drop: [ALL]
    cap_add: [NET_ADMIN]
    security_opt: ["no-new-privileges:true"]
    tmpfs: [/tmp, /run]
    healthcheck: { test: ["CMD", "test", "-e", "/tmp/ready"], start_period: 60s, start_interval: 200ms, interval: 60s }
  postgres:
    image: postgres:17-alpine
    network_mode: service:postgres-net
    depends_on: { postgres-net: { condition: service_healthy, restart: true } }
```

Other commands on the same file (`docker compose ... logs`) do not know the variable; that is what the default after `:-` is
for.

### Tunnel

Apps and services with a `subdomain` can be public, to test on a phone or to receive webhooks, through an
[frp](https://github.com/fatedier/frp) server with [frp-gate](../frp-gate):

```json
"tunnel": { "server": "gate.example.com:7000", "zone": "dev.shop.example.com" }
```

Each developer has a git-ignored `.workspace/dev.env` (`tunnel.identity` names another file):

```bash
FRP_GATE_USER=alice
DEV_DEVICE=pc
FRP_GATE_TOKEN=...
```

`tunnel` then makes them public at `https://<subdomain>.pc.alice.dev.shop.example.com`, and prints the addresses. The subdomain
`""` is the domain itself. A list gives one app several: `["api", "npm"]`. Without a `dev.env` everything is on localhost. **A
name in the tunnel is open to the whole internet**: give no database a `subdomain`. Debug ports are never tunnelled.

A server behind the tunnel gets the public host name and `X-Forwarded-Proto: https`, but not the visitor's IP address.

### The .env files

`env` writes a `.env` next to every committed template in `envTemplates` (`.env.example` or `.env.template`):

```bash
# apps/api/.env.example
API_URL=${DEV_API_URL}
OIDC_ISSUER_URL=${DEV_IDP_URL}
DATABASE_URL=postgres://shop:shop@${DEV_POSTGRES_HOST}/shop
OIDC_CLIENT_SECRET=<shared oidc-client-secret>
SESSION_SECRET=<generated>
MAIL_FROM=<optional: a sender address>
PAYMENT_API_KEY=<the key of your sandbox account>
```

| In the template | In the `.env` |
| --- | --- |
| `${DEV_<NAME>_URL}` | The address of an app or service, or of a further subdomain: `https://…` in the tunnel when there is a `dev.env` and it has a subdomain, else `http://localhost:<port>`. `ADMIN_API` stands for `admin-api`, and for a further subdomain `admin.api`. |
| `${DEV_<NAME>_HOST}` | The same without `http(s)://` |
| `<generated>` | A random secret, made once and then kept. A value under 32 characters is replaced. |
| `<shared NAME>` | The same, with one value for all templates that name it, whatever the key |
| `<optional: …>` | What the developer filled in, or empty |
| any other `<…>` | The same, and `env` lists it while it is empty |
| anything else | As it is |

A key that only the `.env` has is kept, at the end. In a worktree without a `.env`, the main checkout's is the current one: they
share one database, whose content may need the same secrets. Values are never printed. After `env`, start the apps and `infra`
again: they read the files at their start.

## How it works

The apps of a checkout are one Compose project: `<name>-main` for the main checkout, `<name>-<folder>` for a worktree. An app
has three containers, kept between runs:

| Container | |
| --- | --- |
| `<app>-net` | The app's network: published ports and firewall ([confine-network](image/bin/confine-network)). The only one with a privilege (`NET_ADMIN`), and it runs none of the project's code. |
| `<app>-source` | Mirrors the app's part of the checkout from a **read-only** mount into a volume ([mirror-source](image/bin/mirror-source)). It has no network. |
| `<app>-app` | The dev server or the watchers. It waits for the firewall, however it is started. |

**Source** goes one way. File events do not cross a mount from Windows, so the CLI watches the files on the host and names the
changed ones to `source`, which copies them at once; a full pass every 3 seconds covers the rest (deletions, branch switches,
edits made while nothing ran). Git decides what crosses: git-ignored files never do, nor `.env*`, `.npmrc`, `.git` and
`node_modules`, whatever `.gitignore` says. A file that is ignored but committed does not cross either.

**Dependencies** are installed once per lockfile into the volume `<name>-dependencies-<hash>`, which all apps and all
checkouts with that lockfile mount read-only. Two containers do it, both behind the firewall and neither with the checkout
mounted. The first has the registry token, over stdin, and runs no install script. The second runs the scripts of the packages
in `onlyBuiltDependencies` and no others, and has no token. The image has no compiler: a package that has to compile (no
prebuilt binary for Linux) does not work. Both of pnpm's linkers (`isolated`, `hoisted`) work.

**Node** is the image's: one version for all projects, patched in one place. If a project's `engines.node`, `.nvmrc` or
`.node-version` does not allow it, the install stops and says so. **pnpm** is the project's: the exact version of
`packageManager` is installed next to the dependencies, and checked against the hash if the field has one. pnpm versions
differ in how they read the config and lay out `node_modules`, so it has to be the one that wrote the lockfile, while a set of
versions baked into the image would need a new image for every project's update.

**Tool caches** in `node_modules` (`.cache`, `.vite`, `.vite-temp`, `.astro`, `.tmp`) are kept in the app's volume.

**Worktrees** run side by side as long as they run different apps, because an app's ports are fixed. Starting an app that
another checkout runs stops with that checkout's name.

**The CLI** is copied out of the image into `~/.cache/dev-containers/<image id>` on first use.

## Isolation

An app container runs as a normal user without capabilities, on a read-only root file system. It has no mount of the host, no
Docker socket, no token, no other app's source or variables, and cannot change `node_modules`.

| | `egress: none` | `egress: public` |
| --- | --- | --- |
| Internet, DNS | no | yes |
| Home network, this machine, other projects' containers | no | no |
| The services it `uses`, and other containers on its own network | no, but they reach the app | yes |

**Not blocked:**

- An app with `egress: public` can send what it holds to the internet: its variables, its source copy, what it reads from its
  database. An app with `egress: none` can still hand it to whoever requests a page, also through a tunnel.
- `public` means every public address, including your own servers and your home's public IP address.
- An allowed install script runs with internet access and can change the installed packages of all apps with that lockfile.
- The containers share the host's (or Docker Desktop's) kernel. This is a container, not a virtual machine.
- A page from a dev server runs in your browser, on your dev domain. An exported build runs where you load it.
- The infrastructure is the project's own Compose file: it is as isolated as that file makes it.
- What runs on the host stays on the host: the editor, tests, builds and lint, with the host's `node_modules`.
- The CLI runs on the host with your rights, and so does the bootstrap file. Both come from the repository you check out and
  the digest it names.

**On suspicion:** `recreate` deletes the apps' containers, source copies and caches. To drop the dependencies too, run it in
every checkout, then `clean` and `docker volume rm <name>-pnpm-store`.

## Development

```bash
nx test dev-containers       # or ./test.sh: lint, unit tests, integration test against Docker
docker build -t dev-containers:local apps/dev-containers
DEV_CONTAINERS_IMAGE=dev-containers:local node .workspace/dev.mjs run web   # in a project: use the local image
```

The ports and networks of a service come from `uses` ([forward-ports](image/bin/forward-ports),
[infrastructure.mjs](cli/infrastructure.mjs)).

The integration test makes projects named `dc-fixture-*`, uses the ports 10590-10595 and deletes what it made.

A tag `dev-containers-v<x.y.z>` publishes `ghcr.io/telperiontech/dev-containers`; the summary of that run has the `IMAGE` line
for the bootstrap file.

## License

Apache-2.0
