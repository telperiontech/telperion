# shellcheck shell=bash disable=SC2034,SC2154 # variables shared between the test files
# Inputs, config validation and the only cases where the action fails.

invalid_config() {
  jq "$1" "$FIXTURES/config.json" >"$STUB_DIR/config.json"
  serve_runners
  run_action INPUT_CONFIG="$STUB_DIR/config.json"
}

test_inputs_read_config_and_token_from_env() {
  runner b online idle self-hosted spare-box
  serve_runners
  run_action INPUT_CONFIG= INPUT_TOKEN= RUNNER_ROUTE_CONFIG="$FIXTURES/config.json" RUNNER_ROUTE_TOKEN="$TOKEN" INPUT_PROFILE=reverse
  assert_chosen spare '["self-hosted","spare-box"]'
  assert_eq "token in header" "$(cat "$STUB_DIR/last-auth-header")" "Authorization: Bearer $TOKEN"
}

test_inputs_win_over_env() {
  runner b online idle self-hosted spare-box
  serve_runners
  run_action RUNNER_ROUTE_CONFIG=/nowhere.json RUNNER_ROUTE_TOKEN=other INPUT_PROFILE=reverse
  assert_chosen spare '["self-hosted","spare-box"]'
  assert_eq "token in header" "$(cat "$STUB_DIR/last-auth-header")" "Authorization: Bearer $TOKEN"
}

test_inputs_profile_defaults_to_default() {
  runner b online idle self-hosted spare-box
  serve_runners
  run_action INPUT_PROFILE=
  assert_chosen spare '["self-hosted","spare-box"]'
  assert_log "profile 'default' tries: fast, spare"
}

test_fails_without_a_token() {
  run_action INPUT_TOKEN=
  assert_failed_with "::error title=runner-route::no token"
  assert_eq "outputs" "$out_target" ""
}

test_fails_when_the_token_is_rejected() {
  printf '{"message": "Bad credentials"}' >"$STUB_DIR/401.json"
  route "$API/orgs/$ORG/actions/runners?per_page=100&page=1" 401.json 401
  run_action
  assert_failed_with "refused (HTTP 401): check the token and the owner"
  assert_no_log "$TOKEN"
}

test_fails_when_the_org_is_not_found() {
  printf '{"message": "Not Found"}' >"$STUB_DIR/404.json"
  route "$API/orgs/$ORG/actions/runners?per_page=100&page=1" 404.json 404
  run_action
  assert_failed_with "refused (HTTP 404)"
}

test_fails_without_a_config() {
  run_action INPUT_CONFIG=
  assert_failed_with "no config: set the config input or the RUNNER_ROUTE_CONFIG env variable"
}

test_fails_on_a_missing_config_file() {
  run_action INPUT_CONFIG="$STUB_DIR/nope.json"
  assert_failed_with "config file not found"
}

test_fails_on_a_config_that_is_not_json() {
  printf '{"fallback": ' >"$STUB_DIR/config.json"
  run_action INPUT_CONFIG="$STUB_DIR/config.json"
  assert_failed_with "config is not valid JSON"
}

test_fails_on_an_unknown_profile() {
  serve_runners
  run_action INPUT_PROFILE=gpu
  assert_failed_with "unknown profile 'gpu'; the config has: default, none, reverse"
}

test_fails_on_a_profile_naming_an_unknown_target() {
  invalid_config '.profiles.default += ["ghost"]'
  assert_failed_with "profiles.default names an unknown target: ghost"
}

test_fails_on_a_missing_fallback() {
  invalid_config 'del(.fallback)'
  assert_failed_with "fallback must be a runner label or a non-empty array of labels"
}

test_fails_on_targets_without_labels() {
  invalid_config '.targets.spare.labels = []'
  assert_failed_with "targets.spare.labels must be a non-empty array of strings"
}

test_fails_on_a_bad_status() {
  invalid_config '.targets.fast.status = {url: "ftp://x", max_age: 0, accept: true}'
  assert_failed_with "targets.fast.status.url must be an http(s) URL"
  assert_log "targets.fast.status.max_age must be a positive number of seconds"
  assert_log "targets.fast.status.accept must be a jq expression in a string"
}

test_fails_on_an_accept_rule_that_does_not_compile() {
  invalid_config '.targets.fast.status.accept = ".power =="'
  assert_failed_with 'targets.fast.status.accept is not a jq expression: .power =='
}

test_fails_on_a_config_that_is_not_an_object() {
  printf '[]' >"$STUB_DIR/config.json"
  run_action INPUT_CONFIG="$STUB_DIR/config.json"
  assert_failed_with "the config is not a JSON object"
}

test_fails_on_missing_targets_and_profiles() {
  invalid_config '{fallback}'
  assert_failed_with "targets must be an object"
  assert_log "profiles must be an object"
}
