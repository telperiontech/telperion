# shellcheck shell=bash
# GitHub-hosted runners: whether one may be used now.

# Succeeds when hosted runners have room, given the scope $1 (owner.sh), the config $2, the API
# URL $3, the auth header file $4 and the work directory $5. Without `fallback_quota` there is
# nothing to ask. For a public repository standard runners are free, so the quota does not matter.
hosted_has_room() {
  local scope="$1" config="$2" api="$3" header="$4" work="$5" repo code rc=0
  jq -e 'has("fallback_quota")' <<<"$config" >/dev/null || return 0
  repo="$(jq -r .repo <<<"$scope")"
  if [ -n "$repo" ]; then
    code="$(api_get "$header" "$api/repos/$repo" "$work/repo.json" 2>/dev/null)" || rc=$?
    if [ "$rc:$code" = "0:200" ] && jq -e '.private == false' "$work/repo.json" >/dev/null 2>&1; then
      log_info "  hosted runners are free for the public repository $repo"
      return 0
    fi
  fi
  quota_has_room "$scope" "$(jq -c .fallback_quota <<<"$config")" "$header" "$work"
}
