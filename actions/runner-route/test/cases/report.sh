# shellcheck shell=bash disable=SC2034,SC2154 # variables shared between the test files
# report_url: the decision is posted, and nothing depends on it.

REPORT_URL="https://panel.example.test/decisions"

report_config() {
  jq --arg u "$REPORT_URL" '.report_url = $u' "$FIXTURES/config.json" >"$STUB_DIR/config.json"
  printf '{}' >"$STUB_DIR/ok.json"
}

test_report_posts_the_decision_without_the_token() {
  report_config
  route "$REPORT_URL" ok.json 204
  runner b online idle self-hosted spare-box
  serve_runners
  run_action INPUT_CONFIG="$STUB_DIR/config.json" GITHUB_RUN_ID=77 GITHUB_RUN_ATTEMPT=2
  assert_chosen spare '["self-hosted","spare-box"]' idle
  assert_eq "posted" "$(jq -c . "$STUB_DIR/posted.json")" \
    '{"repo":"acme/app","run_id":77,"run_attempt":2,"profile":"default","needs":["linux"],"target":"spare","group":"spare","runner":["self-hosted","spare-box"],"decision":"idle","reason":"has room"}'
  assert_eq "report without token" "$(grep -c "^$REPORT_URL auth=no" "$STUB_DIR/calls")" 1
  assert_no_log "could not be reported"
}

test_report_gives_a_hosted_runner_as_an_array() {
  report_config
  route "$REPORT_URL" ok.json 204
  serve_runners
  run_action INPUT_CONFIG="$STUB_DIR/config.json"
  assert_eq "runner" "$(jq -c .runner "$STUB_DIR/posted.json")" '["ubuntu-latest"]'
}

test_report_that_fails_changes_nothing() {
  report_config
  runner b online idle self-hosted spare-box
  serve_runners
  run_action INPUT_CONFIG="$STUB_DIR/config.json"
  assert_chosen spare '["self-hosted","spare-box"]' idle
  assert_log "the decision could not be reported (curl exit 6)"
  route "$REPORT_URL" ok.json 429
  run_action INPUT_CONFIG="$STUB_DIR/config.json"
  assert_chosen spare '["self-hosted","spare-box"]' idle
  assert_log "the decision could not be reported (HTTP 429)"
}

test_report_tells_of_a_failure_too() {
  report_config
  route "$REPORT_URL" ok.json 204
  serve_runners
  run_action INPUT_CONFIG="$STUB_DIR/config.json" INPUT_NEEDS=gpu
  assert_failed_with 'nothing offers "gpu"'
  assert_eq "decision" "$(jq -c '[.decision, .runner]' "$STUB_DIR/posted.json")" '["none",[]]'
}
