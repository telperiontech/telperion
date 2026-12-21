# shellcheck shell=bash disable=SC2034,SC2154 # variables shared between the test files
# Which target the action picks from the runner list.
# Fixture config: default = [fast (status endpoint, accept .power == "ac"), spare], fallback ubuntu-latest.

test_picks_the_first_target_when_it_qualifies() {
  runner a online idle self-hosted fast-box
  runner b online idle self-hosted spare-box
  serve_runners
  status 10 '{"power": "ac"}'
  run_action
  assert_chosen fast '["self-hosted","fast-box"]'
  assert_log "fast: chosen"
}

test_follows_the_profile_order() {
  runner a online idle self-hosted fast-box
  runner b online idle self-hosted spare-box
  serve_runners
  status 10 '{"power": "ac"}'
  run_action INPUT_PROFILE=reverse
  assert_chosen spare '["self-hosted","spare-box"]'
}

test_skips_a_target_whose_runners_are_busy() {
  runner a online busy self-hosted fast-box
  runner b online idle self-hosted spare-box
  serve_runners
  status 10 '{"power": "ac"}'
  run_action
  assert_chosen spare '["self-hosted","spare-box"]'
  assert_log "fast: skipped, its 1 online runner(s) are busy"
}

test_skips_a_target_whose_runners_are_offline() {
  runner a offline idle self-hosted fast-box
  runner b online idle self-hosted spare-box
  serve_runners
  run_action
  assert_chosen spare '["self-hosted","spare-box"]'
  assert_log "fast: skipped, its 1 runner(s) are offline"
}

test_needs_all_labels_of_a_target_on_one_runner() {
  runner a online idle self-hosted
  runner b online idle fast-box
  runner c online idle self-hosted spare-box
  serve_runners
  status 10 '{"power": "ac"}'
  run_action
  assert_chosen spare '["self-hosted","spare-box"]'
  assert_log "fast: skipped, no runner has the labels self-hosted, fast-box"
}

test_matches_labels_case_insensitively() {
  runner a online idle Self-Hosted FAST-box Linux
  serve_runners
  status 10 '{"power": "ac"}'
  run_action
  assert_chosen fast '["self-hosted","fast-box"]'
}

test_takes_one_idle_runner_among_busy_ones() {
  runner a online busy self-hosted fast-box
  runner b online idle self-hosted fast-box
  serve_runners
  status 10 '{"power": "ac"}'
  run_action
  assert_chosen fast '["self-hosted","fast-box"]'
}

test_falls_back_when_no_target_qualifies() {
  runner a online busy self-hosted fast-box
  runner b offline idle self-hosted spare-box
  serve_runners
  status 10 '{"power": "ac"}'
  run_action
  assert_chosen fallback '"ubuntu-latest"'
  assert_log "no target qualifies: fallback"
}

test_falls_back_for_an_empty_profile() {
  runner a online idle self-hosted spare-box
  serve_runners
  run_action INPUT_PROFILE=none
  assert_chosen fallback '"ubuntu-latest"'
}

test_gives_a_fallback_label_array_as_is() {
  jq '.fallback = ["ubuntu-24.04-arm"]' "$FIXTURES/config.json" >"$STUB_DIR/config.json"
  serve_runners
  run_action INPUT_CONFIG="$STUB_DIR/config.json"
  assert_chosen fallback '["ubuntu-24.04-arm"]'
}

test_reads_every_page_of_runners() {
  runner a online busy self-hosted spare-box
  runner b online busy self-hosted spare-box
  runner c online idle self-hosted spare-box
  serve_runners 2
  run_action INPUT_PROFILE=reverse
  assert_chosen spare '["self-hosted","spare-box"]'
  assert_eq "API pages read" "$(grep -c '/actions/runners' "$STUB_DIR/calls")" 2
}

test_falls_back_when_the_api_fails() {
  route "$API/orgs/$ORG/actions/runners?per_page=100&page=1" runners-1.json 502
  printf '{"message": "bad gateway"}' >"$STUB_DIR/runners-1.json"
  run_action
  assert_chosen fallback '"ubuntu-latest"'
  assert_log "::warning title=runner-route::listing the runners of acme answered HTTP 502"
}

test_falls_back_when_the_api_is_unreachable() {
  route "$API/orgs/$ORG/actions/runners?per_page=100&page=1" @exit:28
  run_action
  assert_chosen fallback '"ubuntu-latest"'
  assert_log "could not list the runners of acme (curl exit 28)"
}

test_falls_back_when_the_api_answers_no_runner_list() {
  route "$API/orgs/$ORG/actions/runners?per_page=100&page=1" runners-1.json
  printf '<html>oops</html>' >"$STUB_DIR/runners-1.json"
  run_action
  assert_chosen fallback '"ubuntu-latest"'
  assert_log "is not the expected JSON"
}

test_lists_the_runners_of_the_owner_input() {
  jq -n '{login: "other-org", type: "Organization"}' >"$STUB_DIR/other.json"
  route "$API/users/other-org" other.json
  RUNNERS_URL="$API/orgs/other-org/actions/runners"
  runner b online idle self-hosted spare-box
  serve_runners
  run_action INPUT_OWNER=other-org INPUT_PROFILE=reverse
  assert_chosen spare '["self-hosted","spare-box"]'
  run_action INPUT_ORG=other-org INPUT_PROFILE=reverse
  assert_chosen spare '["self-hosted","spare-box"]'
}

test_sends_the_token_only_to_the_api_and_never_logs_it() {
  runner a online idle self-hosted fast-box
  serve_runners
  status 10 '{"power": "ac"}'
  run_action
  assert_chosen fast '["self-hosted","fast-box"]'
  assert_eq "API call with token" "$(grep -c '/actions/runners.* auth=yes' "$STUB_DIR/calls")" 1
  assert_eq "status call without token" "$(grep -c "^$STATUS_URL auth=no" "$STUB_DIR/calls")" 1
  assert_eq "token in header" "$(cat "$STUB_DIR/last-auth-header")" "Authorization: Bearer $TOKEN"
  assert_no_log "$TOKEN"
}

test_masks_the_token_in_actions() {
  serve_runners
  run_action GITHUB_ACTIONS=true
  assert_eq "mask commands" "$(grep -c "^::add-mask::$TOKEN\$" <<<"$log")" 1
}
