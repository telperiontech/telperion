# shellcheck shell=bash disable=SC2034,SC2154 # variables shared between the test files
# The owner: an organization (as in the other cases) or a personal account, whose runners
# are listed per repository and whose quota is the user's billing report.

test_owner_user_lists_the_repository_runners() {
  as_user alice photos
  runner b online idle self-hosted spare-box
  serve_runners
  run_action INPUT_PROFILE=reverse
  assert_chosen spare '["self-hosted","spare-box"]' idle
  assert_log "alice is a personal account: runners of alice/photos"
  assert_eq "org calls" "$(grep -c '/orgs/' "$STUB_DIR/calls")" 0
}

test_owner_user_reads_the_user_quota() {
  as_user alice photos
  runner b online busy self-hosted spare-box
  serve_runners
  serve_usage "$(usage_item photos "Actions Linux" 1700 0.006)" "$(usage_item notes "Actions Linux" 1000 0.006)"
  serve_public_repos notes
  queue_config '{"included_usd": 12, "reserve_usd": 1.2}'
  run_action INPUT_CONFIG="$STUB_DIR/config.json" INPUT_PROFILE=reverse
  assert_chosen fallback '"ubuntu-latest"' fallback
  assert_log "hosted quota: 10.2 of 12 USD used this month (reserve 1.2 USD): has room"
  assert_eq "user billing calls" "$(grep -c "^$API/users/alice/settings/billing/usage" "$STUB_DIR/calls")" 1
  assert_eq "org calls" "$(grep -c '/orgs/\|/organizations/' "$STUB_DIR/calls")" 0
}

test_owner_user_counts_only_public_repositories_as_free() {
  as_user alice photos
  runner b online busy self-hosted spare-box
  serve_runners
  serve_usage "$(usage_item photos "Actions Linux" 1900 0.006)"
  jq -n '[{name: "photos", private: true}, {name: "notes", private: false}]' >"$STUB_DIR/public-1.json"
  route "$PUBLIC_REPOS_URL&per_page=100&page=1" public-1.json
  queue_config '{"included_usd": 12, "reserve_usd": 1.2}'
  run_action INPUT_CONFIG="$STUB_DIR/config.json" INPUT_PROFILE=reverse
  assert_chosen spare '["self-hosted","spare-box"]' queue
  assert_log "hosted quota: 11.4 of 12 USD used"
}

test_owner_user_quota_refused_names_the_user_permission() {
  as_user alice photos
  runner b online busy self-hosted spare-box
  serve_runners
  printf '{"message": "Resource not accessible by personal access token"}' >"$STUB_DIR/403.json"
  route "$USAGE_URL_BASE?year=$(date -u +%Y)&month=$((10#$(date -u +%m)))" 403.json 403
  queue_config '{"included_usd": 12}'
  run_action INPUT_CONFIG="$STUB_DIR/config.json" INPUT_PROFILE=reverse
  assert_chosen spare '["self-hosted","spare-box"]' queue
  assert_log "could not read the billing usage of alice (HTTP 403)"
  assert_log "Plan: read"
}

test_owner_user_needs_the_repository() {
  as_user alice photos
  run_action GITHUB_REPOSITORY=
  assert_failed_with "alice is a personal account: its runners are per repository, and GITHUB_REPOSITORY is not set"
}

test_owner_org_reports_its_kind() {
  runner b online idle self-hosted spare-box
  serve_runners
  run_action INPUT_PROFILE=reverse
  assert_chosen spare '["self-hosted","spare-box"]'
  assert_log "acme is an organization"
}

test_owner_input_wins_over_the_repository_owner() {
  as_user alice photos
  runner b online idle self-hosted spare-box
  serve_runners
  run_action INPUT_PROFILE=reverse GITHUB_REPOSITORY_OWNER=someone-else INPUT_OWNER=alice
  assert_chosen spare '["self-hosted","spare-box"]'
  assert_log "alice is a personal account"
}

test_owner_old_org_input_still_works() {
  as_user alice photos
  runner b online idle self-hosted spare-box
  serve_runners
  run_action INPUT_PROFILE=reverse GITHUB_REPOSITORY_OWNER=someone-else INPUT_ORG=alice
  assert_chosen spare '["self-hosted","spare-box"]'
}

test_owner_unknown_fails() {
  printf '{"message": "Not Found"}' >"$STUB_DIR/404.json"
  route "$API/users/ghost" 404.json 404
  run_action INPUT_OWNER=ghost
  assert_failed_with "looking up the owner ghost was refused (HTTP 404)"
}

test_owner_lookup_error_takes_an_organization() {
  : >"$STUB_DIR/routes"
  runner b online idle self-hosted spare-box
  serve_runners
  run_action INPUT_PROFILE=reverse
  assert_chosen spare '["self-hosted","spare-box"]'
  assert_log "could not tell whether acme is an organization or a user (curl exit 6); taking it as an organization"
}
