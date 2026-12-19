# shellcheck shell=bash
# The org's GitHub-hosted Actions quota, for "fallback_quota": {"included_usd", "reserve_usd"}.
#
# GitHub counts the compute included in a plan as money (GitHub Free: 12 USD a month, which
# is 2000 minutes of standard 2-core Linux at 0.006 USD), and each SKU at its own price
# (arm64 Linux 0.005, Windows 0.010, ...). So the used amount is the gross amount of the
# month's Actions minutes in the org's billing usage report, without its public
# repositories, which are free. A repository the token cannot see as public counts.

# Succeeds when the quota $3 (fallback_quota, defaults filled in) has room this month:
# used < included_usd - reserve_usd. Logs the numbers. Any error reading the usage counts
# as no room, with a warning. $1 API URL, $2 org, $4 auth header file, $5 work directory.
quota_has_room() {
  local api="$1" org="$2" quota="$3" header="$4" work="$5"
  local year month code rc=0 page=1 repos=() body used verdict used_usd included reserve

  year="$(date -u +%Y)"
  month="$((10#$(date -u +%m)))"
  code="$(api_get "$header" "$api/organizations/$org/settings/billing/usage?year=$year&month=$month" "$work/usage.json")" || rc=$?
  if [ "$rc" -ne 0 ] || [ "$code" != "200" ] || ! jq -e '.usageItems | type == "array"' "$work/usage.json" >/dev/null 2>&1; then
    log_warn "could not read the billing usage of $org ($( [ "$rc" -ne 0 ] && echo "curl exit $rc" || echo "HTTP $code")); counting the hosted quota as used up. The token needs the organization permission Administration: read."
    return 1
  fi

  while :; do
    body="$work/public-repos-$page.json"
    rc=0
    code="$(api_get "$header" "$api/orgs/$org/repos?type=public&per_page=100&page=$page" "$body")" || rc=$?
    if [ "$rc" -ne 0 ] || [ "$code" != "200" ] || ! jq -e 'type == "array"' "$body" >/dev/null 2>&1; then
      log_warn "could not list the public repositories of $org; counting the hosted quota as used up"
      return 1
    fi
    repos+=("$body")
    [ "$(jq length "$body")" -eq 100 ] && [ "$page" -lt 50 ] || break
    page=$((page + 1))
  done

  used="$(jq -n --slurpfile usage "$work/usage.json" '
    ([inputs | .[].name] | map({key: ., value: true}) | from_entries) as $public
    | [$usage[0].usageItems[]
       | select((.product | ascii_downcase) == "actions"
                and (.unitType | ascii_downcase) == "minutes"
                and ($public[.repositoryName // ""] | not))
       | .grossAmount // 0]
    | add // 0' "${repos[@]}")"

  verdict="$(jq -nr --argjson used "$used" --argjson q "$quota" '
    ($q.included_usd - $q.reserve_usd) as $limit
    | "\(if $used < $limit then "room" else "full" end) \($used * 100 | round / 100) \($q.included_usd) \($q.reserve_usd)"')"
  read -r verdict used_usd included reserve <<<"$verdict"
  log_info "  hosted quota: $used_usd of $included USD used this month (reserve $reserve USD): $( [ "$verdict" = room ] && echo "has room" || echo "no room")"
  [ "$verdict" = room ]
}
