# shellcheck shell=bash disable=SC2034,SC2154 # variables shared between the test files
# GitHub-hosted runners: public repositories, and the new keys of the config.

# all_busy_with_a_full_quota: spare is busy and the hosted quota is used up.
all_busy_with_a_full_quota() {
  runner b online busy self-hosted spare-box
  serve_runners
  serve_usage "$(usage_item app-one "Actions Linux" 5000 0.006)"
  serve_public_repos
  queue_config '{"included_usd": 12}'
}

test_hosted_is_free_for_a_public_repository() {
  all_busy_with_a_full_quota
  printf '{"private": false}' >"$STUB_DIR/repo.json"
  route "$API/repos/$REPO" repo.json
  run_action INPUT_CONFIG="$STUB_DIR/config.json" INPUT_PROFILE=reverse
  assert_chosen fallback '"ubuntu-latest"' fallback
  assert_log "hosted runners are free for the public repository acme/app"
  assert_eq "billing calls" "$(grep -c '/settings/billing/' "$STUB_DIR/calls")" 0
}

test_hosted_asks_the_quota_for_a_private_or_unreadable_repository() {
  all_busy_with_a_full_quota
  run_action INPUT_CONFIG="$STUB_DIR/config.json" INPUT_PROFILE=reverse
  assert_chosen spare '["self-hosted","spare-box"]' queue
  printf '{"private": true}' >"$STUB_DIR/repo.json"
  route "$API/repos/$REPO" repo.json
  run_action INPUT_CONFIG="$STUB_DIR/config.json" INPUT_PROFILE=reverse
  assert_chosen spare '["self-hosted","spare-box"]' queue
}

test_fails_on_bad_hosted_runners() {
  invalid_config '.hosted = {spare: {runs_on: [], offers: ["Linux"], usd_per_minute: -1}, x: 3}'
  assert_failed_with "hosted.spare.runs_on must be a runner label or a non-empty array of labels"
  assert_log 'hosted.spare.offers must be a non-empty array of names made of a-z, 0-9, ".", "_" and "-"'
  assert_log "hosted.spare.usd_per_minute must be a number of USD (0 or more)"
  assert_log "hosted.spare has the name of a target"
  assert_log "hosted.x must be an object"
}

test_fails_on_bad_groups() {
  invalid_config '.targets.spare.groups = [] | .targets.fast.groups = [{labels: [], offers: [], limit: 0}]'
  assert_failed_with "targets.spare.groups must be a non-empty array"
  assert_log "targets.fast.groups[0].name must be a string"
  assert_log "targets.fast.groups[0].labels must be a non-empty array of strings"
  assert_log "targets.fast.groups[0].offers must be a non-empty array"
  assert_log "targets.fast.groups[0].limit must be a number of jobs (1 or more)"
}

test_fails_on_a_bad_report_url() {
  invalid_config '.report_url = "panel"'
  assert_failed_with "report_url must be an http(s) URL"
}
