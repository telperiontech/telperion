# syntax=docker/dockerfile:1
# Switchyard: panel for self-hosted runners. One image with both programs, the
# server (Angular UI embedded) and the agent.
#
# The context is apps/switchyard. The UI's workspace libraries, go-kit and the
# runner-route action (contract test) come from the repo root, passed as the
# named build context "workspace":
#
#   docker build --build-context workspace=../.. .                         (in apps/switchyard)
#   docker build --build-context workspace=. --target test apps/switchyard (repo root)

# UI: built once on the build platform; its output is the same for every architecture.
FROM --platform=$BUILDPLATFORM node:22-bookworm-slim AS ui
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0 NX_DAEMON=false NX_NO_CLOUD=true CI=true
RUN corepack enable
WORKDIR /workspace
# hadolint ignore=DL3022
COPY --from=workspace package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN --mount=type=cache,id=switchyard-pnpm-store,target=/pnpm-store \
    pnpm install --frozen-lockfile --store-dir /pnpm-store
# All of libs/ (sources only, see the root .dockerignore): the UI's libraries
# import further workspace libraries, and a hand-kept list would go stale.
# hadolint ignore=DL3022
COPY --from=workspace tsconfig.base.json ./
# hadolint ignore=DL3022
COPY --from=workspace libs libs
COPY ui apps/switchyard/ui
# Nx sees only switchyard-ui and nx-utils (whose gzip-budget executor
# check-budget runs): a plugin-free nx.json (the repo's plugins need projects
# this stage does not copy) and no other project.json. The libraries are
# compiled from source.
RUN echo '{}' > nx.json \
    && find libs -name project.json -not -path 'libs/nx-utils/project.json' -delete \
    && pnpm exec nx run-many -t test,check-budget -p switchyard-ui --skip-nx-cache

# The Go sources without the UI, which the agent does not need.
FROM --platform=$BUILDPLATFORM golang:1.25-alpine AS src
# The module sits at its repo path: go.mod replaces go-kit with ../../libs/go-kit.
WORKDIR /src/apps/switchyard
# hadolint ignore=DL3022
COPY --from=workspace libs/go-kit /src/libs/go-kit
COPY go.mod go.sum ./
RUN go mod download
COPY cmd ./cmd
COPY internal ./internal
COPY test ./test
COPY examples ./examples

# A made-up GitHub, and a made-up month of history, for the memory check (test/rss):
#   docker build --build-context workspace=../.. --target fake-github .
FROM src AS fake-github-build
RUN CGO_ENABLED=0 go build -o /out/ ./test/fakegithub ./test/fakehistory

FROM scratch AS fake-github
COPY --from=fake-github-build /out/ /
EXPOSE 7900
USER 65532:65532
ENTRYPOINT ["/fakegithub"]

FROM src AS server-src
COPY --from=ui /workspace/apps/switchyard/internal/web/dist ./internal/web/dist

# Unit tests, and the contract test that runs the real runner-route action:
#   docker build --build-context workspace=../.. --target test .
FROM server-src AS test
# What the action needs on a runner.
# hadolint ignore=DL3018
RUN apk add --no-cache bash curl jq
# hadolint ignore=DL3022
COPY --from=workspace actions/runner-route /src/actions/runner-route
# Released versions that workflows may still pin: they must understand today's status too.
ADD https://github.com/telperiontech/telperion.git#runner-route-v1.2.0:actions/runner-route /old/1.2.0
ADD https://github.com/telperiontech/telperion.git#runner-route-v1.3.0:actions/runner-route /old/1.3.0
ENV OLD_RUNNER_ROUTES=/old
RUN go vet ./... && GOOS=darwin go vet ./cmd/switchyard-agent ./internal/agent/... \
    && GOOS=windows go vet ./cmd/switchyard-agent ./internal/agent/... && go test ./...

FROM server-src AS build
ARG TARGETOS
ARG TARGETARCH
ARG VERSION=dev
# Pure Go (no cgo), so cross-compiling for arm64 needs no emulation.
RUN CGO_ENABLED=0 GOOS=$TARGETOS GOARCH=$TARGETARCH \
    go build -trimpath -ldflags "-s -w -X main.version=${VERSION}" -o /out/ ./cmd/switchyard ./cmd/switchyard-agent \
    && mkdir -p /out/data

# The agent as plain binaries, for the machines it runs on (a release's files):
#   docker build --build-context workspace=../.. --target agents --output dist/agents .
FROM src AS agents-build
ARG VERSION=dev
RUN set -e; for target in darwin/amd64 darwin/arm64 linux/amd64 linux/arm64 windows/amd64 windows/arm64; do \
      os=${target%/*}; arch=${target#*/}; ext=; [ "$os" != windows ] || ext=.exe; \
      CGO_ENABLED=0 GOOS=$os GOARCH=$arch go build -trimpath -ldflags "-s -w -X main.version=${VERSION}" \
        -o "/out/switchyard-agent-$os-$arch$ext" ./cmd/switchyard-agent; \
    done; \
    cd /out; sha256sum switchyard-agent-* > switchyard-agent-SHA256SUMS

FROM scratch AS agents
COPY --from=agents-build /out/ /

# Last stage: what a plain docker build produces.
FROM gcr.io/distroless/static-debian12:nonroot AS runtime
COPY --from=build /out/switchyard /out/switchyard-agent /usr/local/bin/
COPY --from=build --chown=nonroot:nonroot /out/data /data
# Keeps the Go heap well under the 64 MB RSS target.
ENV GOMEMLIMIT=40MiB
VOLUME ["/data"]
# 7800 agents and 7801 admin (UI, API): behind an HTTPS proxy.
# 7802 internal (status, metrics, health): no login, never publish it.
EXPOSE 7800 7801 7802
USER nonroot:nonroot
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s CMD ["/usr/local/bin/switchyard", "healthcheck"]
ENTRYPOINT ["/usr/local/bin/switchyard"]
