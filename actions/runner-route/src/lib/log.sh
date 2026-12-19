# shellcheck shell=bash
# Logging for runner-route. Everything goes to stderr, so a function's stdout stays its
# data (functions are called inside command substitutions). The runner reads workflow
# commands (::warning::, ::error::, ::add-mask::) from stderr as well.

log_info() {
  printf '%s\n' "$*" >&2
}

log_warn() {
  printf '::warning title=runner-route::%s\n' "$*" >&2
}

# Fails the action. Only for a missing or invalid config, profile or token.
die() {
  printf '::error title=runner-route::%s\n' "$*" >&2
  exit 1
}

# Hides a secret in the job log. Outside Actions there is no log to protect, and the
# command itself would print the value.
mask() {
  [ "${GITHUB_ACTIONS:-}" = "true" ] || return 0
  printf '::add-mask::%s\n' "$1" >&2
}
