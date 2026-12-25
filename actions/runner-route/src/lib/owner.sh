# shellcheck shell=bash
# The owner whose runners and hosted quota the action reads: an organization (runners at
# the org, its billing report) or a personal account (runners per repository, the user's
# billing report). Resolved once into a scope, so the rest of the action runs one path.

# Prints the scope of owner $2 (for a user: of repository $3) as a JSON object:
#   {kind, owner, repo, scopes, name (for messages: the org, or the repository), description, runners_url, usage_url, public_repos_url, billing_hint}
# where scopes are the owner and the repository in lower case (what a group may serve), and the URLs have no query string beyond the fixed filters (the callers add paging and
# the month). The owner's type comes from GET /users/{owner}. An unknown owner or a
# rejected token fails the action; any other failure (network, 5xx, bad JSON) is logged
# and the owner is taken as an organization, as before v1.2.0. $1 API URL, $4 auth header
# file, $5 work directory.
owner_scope() {
  local api="$1" owner="$2" repo="$3" header="$4" work="$5" code rc=0 type
  code="$(api_get "$header" "$api/users/$owner" "$work/owner.json")" || rc=$?
  case "$rc:$code" in
    0:200) type="$(jq -r '.type // "" | strings' "$work/owner.json" 2>/dev/null || true)" ;;
    0:401 | 0:403 | 0:404) die "looking up the owner $owner was refused (HTTP $code): check the token and the owner" ;;
    *) type="" ;;
  esac
  case "$type" in
    Organization | User) ;;
    *)
      log_warn "could not tell whether $owner is an organization or a user ($( [ "$rc" -ne 0 ] && echo "curl exit $rc" || echo "HTTP $code, type '${type}'")); taking it as an organization"
      type=Organization
      ;;
  esac
  [ "$type" = Organization ] || [ -n "$repo" ] || die "$owner is a personal account: its runners are per repository, and GITHUB_REPOSITORY is not set"

  jq -nc --arg api "$api" --arg owner "$owner" --arg repo "$repo" --arg type "$type" '
    {
      Organization: {
        kind: "organization",
        owner: $owner,
        name: $owner,
        description: "an organization",
        runners_url: "\($api)/orgs/\($owner)/actions/runners",
        usage_url: "\($api)/organizations/\($owner)/settings/billing/usage",
        public_repos_url: "\($api)/orgs/\($owner)/repos?type=public",
        billing_hint: "the organization permission Administration: read"
      },
      User: {
        kind: "user",
        owner: $owner,
        name: $repo,
        description: "a personal account: runners of \($repo)",
        runners_url: "\($api)/repos/\($repo)/actions/runners",
        usage_url: "\($api)/users/\($owner)/settings/billing/usage",
        public_repos_url: "\($api)/users/\($owner)/repos?type=owner",
        billing_hint: "the account permission Plan: read"
      }
    }[$type] + {repo: $repo, scopes: ([$owner, $repo] | map(select(. != "") | ascii_downcase))}'
}
