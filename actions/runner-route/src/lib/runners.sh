# shellcheck shell=bash
# The owner's self-hosted runners: GET /orgs/{org}/actions/runners for an organization,
# GET /repos/{owner}/{repo}/actions/runners for a personal account (see owner.sh).

# Writes every runner listed at URL $1 (all pages) as one JSON array to file $4, with the
# auth header file $3; $2 names the scope in messages. A rejected token or unknown scope
# (401, 403, 404) fails the action; any other failure (network, 5xx, bad JSON) leaves an
# empty list, so every target that counts runners is skipped.
runners_fetch() {
  local url="$1" scope="$2" header="$3" out="$4"
  local page=1 code rc body pages=() fetched total

  while :; do
    body="$out.page-$page"
    rc=0
    code="$(api_get "$header" "$url?per_page=100&page=$page" "$body")" || rc=$?
    if [ "$rc" -ne 0 ]; then
      log_warn "could not list the runners of $scope (curl exit $rc); no self-hosted target qualifies"
      break
    fi
    case "$code" in
      200) ;;
      401 | 403 | 404)
        die "listing the runners of $scope was refused (HTTP $code): check the token and the owner"
        ;;
      *)
        log_warn "listing the runners of $scope answered HTTP $code; no self-hosted target qualifies"
        break
        ;;
    esac
    if ! jq -e '.runners | type == "array"' "$body" >/dev/null 2>&1; then
      log_warn "the runner list of $scope is not the expected JSON; no self-hosted target qualifies"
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
