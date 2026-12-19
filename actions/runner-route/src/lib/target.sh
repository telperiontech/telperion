# shellcheck shell=bash
# Whether one target of the config qualifies.

# Checks target $2 (its config object, defaults filled in) against the runner list in
# file $1, keeping a status answer under directory $3. Prints nothing and succeeds when
# it qualifies; else prints why not and fails.
target_check() {
  local runners="$1" target="$2" work="$3" name="$4"
  runners_check "$runners" "$(jq -c .labels <<<"$target")" || return 1
  jq -e 'has("status")' <<<"$target" >/dev/null || return 0
  status_check "$(jq -c .status <<<"$target")" "$work/status-$name.json"
}
