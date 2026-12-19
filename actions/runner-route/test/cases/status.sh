# shellcheck shell=bash disable=SC2034,SC2154 # variables shared between the test files
# A target's status endpoint: answer, freshness and the accept rule.
# Fixture: fast has status (max_age 120, accept .power == "ac"); spare has none.

status_case_setup() {
  runner a online idle self-hosted fast-box
  runner b online idle self-hosted spare-box
  serve_runners
}

test_status_skips_a_stale_status() {
  status_case_setup
  status 300 '{"power": "ac"}'
  run_action
  assert_chosen spare '["self-hosted","spare-box"]'
  assert_log "fast: skipped, its status is 30"
  assert_log "s old (max_age 120)"
}

test_status_skips_a_status_from_the_far_future() {
  status_case_setup
  status -3600 '{"power": "ac"}'
  run_action
  assert_chosen spare '["self-hosted","spare-box"]'
}

test_status_skips_when_the_accept_rule_is_false() {
  status_case_setup
  status 10 '{"power": "battery"}'
  run_action
  assert_chosen spare '["self-hosted","spare-box"]'
  assert_log 'fast: skipped, its status does not pass the accept rule .power == "ac"'
}

test_status_skips_when_the_accept_rule_errors() {
  jq '.targets.fast.status.accept = ".ssid | test(\"home\")"' "$FIXTURES/config.json" >"$STUB_DIR/config.json"
  status_case_setup
  status 10 '{"ssid": null}'
  run_action INPUT_CONFIG="$STUB_DIR/config.json"
  assert_chosen spare '["self-hosted","spare-box"]'
}

test_status_needs_accept_to_be_exactly_true() {
  jq '.targets.fast.status.accept = ".power"' "$FIXTURES/config.json" >"$STUB_DIR/config.json"
  status_case_setup
  status 10 '{"power": "ac"}'
  run_action INPUT_CONFIG="$STUB_DIR/config.json"
  assert_chosen spare '["self-hosted","spare-box"]'
}

test_status_skips_on_a_timeout() {
  status_case_setup
  route "$STATUS_URL" @exit:28
  run_action
  assert_chosen spare '["self-hosted","spare-box"]'
  assert_log "fast: skipped, its status endpoint did not answer (curl exit 28)"
}

test_status_skips_an_unreachable_endpoint() {
  status_case_setup
  run_action
  assert_chosen spare '["self-hosted","spare-box"]'
  assert_log "fast: skipped, its status endpoint did not answer (curl exit 6)"
}

test_status_skips_an_http_error() {
  status_case_setup
  printf 'not found' >"$STUB_DIR/404.txt"
  route "$STATUS_URL" 404.txt 404
  run_action
  assert_chosen spare '["self-hosted","spare-box"]'
  assert_log "fast: skipped, its status endpoint answered HTTP 404"
}

test_status_skips_a_body_that_is_not_json() {
  status_case_setup
  printf '<html>sleeping</html>' >"$STUB_DIR/status.html"
  route "$STATUS_URL" status.html
  run_action
  assert_chosen spare '["self-hosted","spare-box"]'
  assert_log "fast: skipped, its status is not a JSON object"
}

test_status_skips_a_status_without_time() {
  status_case_setup
  printf '{"power": "ac", "time": "now"}' >"$STUB_DIR/status.json"
  route "$STATUS_URL" status.json
  run_action
  assert_chosen spare '["self-hosted","spare-box"]'
  assert_log "fast: skipped, its status has no numeric time"
}

test_status_defaults_max_age_to_120_and_accept_to_true() {
  jq '.targets.fast.status |= {url}' "$FIXTURES/config.json" >"$STUB_DIR/config.json"
  status_case_setup
  status 100
  run_action INPUT_CONFIG="$STUB_DIR/config.json"
  assert_chosen fast '["self-hosted","fast-box"]'

  status 200
  run_action INPUT_CONFIG="$STUB_DIR/config.json"
  assert_chosen spare '["self-hosted","spare-box"]'
}

test_status_is_not_fetched_when_the_runners_already_rule_a_target_out() {
  runner a online busy self-hosted fast-box
  runner b online idle self-hosted spare-box
  serve_runners
  status 10 '{"power": "ac"}'
  run_action
  assert_chosen spare '["self-hosted","spare-box"]'
  assert_eq "status calls" "$(grep -c "^$STATUS_URL" "$STUB_DIR/calls")" 0
}
