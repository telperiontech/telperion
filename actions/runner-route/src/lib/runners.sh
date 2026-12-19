# shellcheck shell=bash
# The org's self-hosted runners, from GET /orgs/{org}/actions/runners.

# Writes every runner of org $2 (all pages) as one JSON array to file $4, calling the API
# at $1 with the auth header file $3. A rejected token or unknown org (401, 403, 404)
# fails the action; any other failure (network, 5xx, bad JSON) leaves an empty list, so
# every target is skipped.
runners_fetch() {
  local api="$1" org="$2" header="$3" out="$4"
  local page=1 code rc body pages=() fetched total

  while :; do
    body="$out.page-$page"
    rc=0
    code="$(api_get "$header" "$api/orgs/$org/actions/runners?per_page=100&page=$page" "$body")" || rc=$?
    if [ "$rc" -ne 0 ]; then
      log_warn "could not list the runners of $org (curl exit $rc); no self-hosted target qualifies"
      break
    fi
    case "$code" in
      200) ;;
      401 | 403 | 404)
        die "listing the runners of $org was refused (HTTP $code): check the token and the org"
        ;;
      *)
        log_warn "listing the runners of $org answered HTTP $code; no self-hosted target qualifies"
        break
        ;;
    esac
    if ! jq -e '.runners | type == "array"' "$body" >/dev/null 2>&1; then
      log_warn "the runner list of $org is not the expected JSON; no self-hosted target qualifies"
      break
    fi
    pages+=("$body")
    fetched="$(jq -s 'map(.runners | length) | add' "${pages[@]}")"
    total="$(jq '.total_count // 0' "$body")"
    if [ "$(jq '.runners | length' "$body")" -eq 0 ] || [ "$fetched" -ge "$total" ] || [ "$page" -ge 50 ]; then
      jq -s '[.[].runners[]]' "${pages[@]}" >"$out"
      return 0
    fi
    page=$((page + 1))
  done

  printf '[]\n' >"$out"
}

# Prints "<with labels> <online> <online and idle>" (tab-separated) for the runners in
# file $1 that carry all labels $2 (a JSON array; case-insensitive, as GitHub matches them).
runners_counts() {
  jq -r --argjson want "$2" '
    ($want | map(ascii_downcase)) as $want
    | map(select(($want - [.labels[].name | ascii_downcase]) | length == 0))
    | [length,
       (map(select(.status == "online")) | length),
       (map(select(.status == "online" and (.busy | not))) | length)]
    | @tsv' "$1"
}

# Checks the runner list in file $1 for a target with labels $2 (a JSON array).
# Prints nothing and succeeds when an online, idle runner carries all the labels;
# else prints why not and fails.
runners_check() {
  local with online idle
  IFS=$'\t' read -r with online idle <<<"$(runners_counts "$1" "$2")"
  [ "$idle" -gt 0 ] && return 0
  if [ "$with" -eq 0 ]; then
    printf 'no runner has the labels %s\n' "$(jq -r 'join(", ")' <<<"$2")"
  elif [ "$online" -eq 0 ]; then
    printf 'its %s runner(s) are offline\n' "$with"
  else
    printf 'its %s online runner(s) are busy\n' "$online"
  fi
  return 1
}

# Prints how many runners in file $1 carry all labels $2 and are online, busy or not.
runners_online() {
  local with online idle
  IFS=$'\t' read -r with online idle <<<"$(runners_counts "$1" "$2")"
  printf '%s\n' "$online"
}
