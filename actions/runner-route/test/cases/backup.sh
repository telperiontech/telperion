# shellcheck shell=bash disable=SC2034,SC2154 # variables shared between the test files
# status.backup_urls: the next address is asked only when one gives no usable status.

BACKUP_URL="https://backup.example.test/status.json"
SECOND_BACKUP_URL="https://backup-2.example.test/status.json"

# backup_case_setup [<jq filter on the config>]: idle runners for fast and spare, and as
# $STUB_DIR/config.json the fixture config with BACKUP_URL as fast's backup.
backup_case_setup() {
  runner a online idle self-hosted fast-box
  runner b online idle self-hosted spare-box
  serve_runners
  backup_config "${1:-.}"
}

backup_config() {
  jq --arg backup "$BACKUP_URL" ".targets.fast.status.backup_urls = [\$backup] | $1" \
    "$FIXTURES/config.json" >"$STUB_DIR/config.json"
}

# backup_status <age in seconds> <extra JSON fields> [<url>]: a status at BACKUP_URL.
backup_status() {
  jq -n --argjson t "$(($(date +%s) - $1))" --argjson extra "$2" '{time: $t} + $extra' >"$STUB_DIR/backup-status.json"
  route "${3:-$BACKUP_URL}" backup-status.json
}

# assert_calls <url> <count>
assert_calls() {
  assert_eq "calls of $1" "$(grep -cF "$1 " "$STUB_DIR/calls")" "$2"
}

# assert_backup_used <why the first address failed>: with a good backup, fast is chosen.
assert_backup_used() {
  backup_status 10 '{"power": "ac"}'
  run_action INPUT_CONFIG="$STUB_DIR/config.json"
  assert_chosen fast '["self-hosted","fast-box"]' idle
  assert_log "  fast: status read from backup 1, because $1"
  assert_calls "$BACKUP_URL" 1
}

test_backup_is_not_asked_when_the_first_address_is_good() {
  backup_case_setup
  status 10 '{"power": "ac"}'
  backup_status 10 '{"power": "ac"}'
  run_action INPUT_CONFIG="$STUB_DIR/config.json"
  assert_chosen fast '["self-hosted","fast-box"]' idle
  assert_calls "$STATUS_URL" 1
  assert_calls "$BACKUP_URL" 0
  assert_no_log "backup"
}

test_backup_is_used_when_the_first_address_does_not_answer() {
  backup_case_setup
  route "$STATUS_URL" @exit:28
  assert_backup_used "its status endpoint did not answer (curl exit 28)"
}

test_backup_is_used_on_an_http_error() {
  backup_case_setup
  printf 'not found' >"$STUB_DIR/404.txt"
  route "$STATUS_URL" 404.txt 404
  assert_backup_used "its status endpoint answered HTTP 404"
}

test_backup_is_used_when_the_first_body_is_not_a_json_object() {
  backup_case_setup
  printf '["ac"]' >"$STUB_DIR/array.json"
  route "$STATUS_URL" array.json
  assert_backup_used "its status is not a JSON object"
}

test_backup_is_used_when_the_first_body_is_empty() {
  backup_case_setup
  : >"$STUB_DIR/empty.json"
  route "$STATUS_URL" empty.json
  assert_backup_used "its status is not a JSON object"
}

test_backup_is_used_when_the_first_status_has_no_time() {
  backup_case_setup
  printf '{"power": "ac"}' >"$STUB_DIR/status.json"
  route "$STATUS_URL" status.json
  assert_backup_used "its status has no numeric time"
}

test_backup_is_used_when_the_first_status_is_stale() {
  backup_case_setup
  status 300 '{"power": "ac"}'
  assert_backup_used "its status is 30"
  assert_log "s old (max_age 120)"
}

test_backup_order_is_kept() {
  backup_case_setup ".targets.fast.status.backup_urls += [\"$SECOND_BACKUP_URL\"]"
  backup_status 10 '{"power": "ac"}' "$SECOND_BACKUP_URL"
  run_action INPUT_CONFIG="$STUB_DIR/config.json"
  assert_chosen fast '["self-hosted","fast-box"]' idle
  assert_log "fast: status read from backup 2, because its status endpoint did not answer (curl exit 6); backup 1: its status endpoint did not answer (curl exit 6)"
  assert_no_log "example.test/status"
}

test_backup_all_bad_gives_the_fallback() {
  backup_case_setup '.profiles.default = ["fast"]'
  route "$STATUS_URL" @exit:7
  backup_status 300 '{"power": "ac"}'
  run_action INPUT_CONFIG="$STUB_DIR/config.json"
  assert_chosen fallback '"ubuntu-latest"' fallback
  assert_log "fast: skipped, its status endpoint did not answer (curl exit 7); backup 1: its status is 30"
}

test_backup_answer_does_not_mix_with_an_earlier_one() {
  backup_case_setup '.profiles.default = ["fast"]'
  status 300 '{"power": "ac"}'
  route "$BACKUP_URL" @exit:28
  run_action INPUT_CONFIG="$STUB_DIR/config.json"
  assert_chosen fallback '"ubuntu-latest"' fallback
}

test_backup_is_not_asked_when_the_first_status_is_on_battery() {
  backup_case_setup
  status 10 '{"power": "battery"}'
  backup_status 10 '{"power": "ac"}'
  run_action INPUT_CONFIG="$STUB_DIR/config.json"
  assert_chosen spare '["self-hosted","spare-box"]' idle
  assert_log 'fast: skipped, its status does not pass the accept rule .power == "ac"'
  assert_calls "$BACKUP_URL" 0
}

test_backup_is_not_asked_when_the_first_status_has_no_room() {
  backup_case_setup '.targets.fast.status.free = ".capacity - .busy"'
  status 10 '{"power": "ac", "busy": 8, "capacity": 8}'
  backup_status 10 '{"power": "ac", "busy": 0, "capacity": 8}'
  run_action INPUT_CONFIG="$STUB_DIR/config.json"
  assert_chosen spare '["self-hosted","spare-box"]' idle
  assert_log "fast: skipped, its status shows no free capacity (free 0 of 8)"
  assert_calls "$BACKUP_URL" 0
}

test_backup_status_must_pass_the_accept_rule() {
  backup_case_setup
  backup_status 10 '{"power": "battery"}'
  run_action INPUT_CONFIG="$STUB_DIR/config.json"
  assert_chosen spare '["self-hosted","spare-box"]' idle
  assert_log 'fast: skipped, its status does not pass the accept rule .power == "ac"'
}

test_backup_status_gives_the_weight_when_queueing() {
  runner b online busy self-hosted spare-box
  serve_runners
  backup_config '.when_busy = "queue" | .targets.fast.status.free = ".capacity - .busy"'
  route "$STATUS_URL" @exit:7
  backup_status 10 '{"power": "ac", "busy": 8, "capacity": 8}'
  run_action INPUT_CONFIG="$STUB_DIR/config.json" INPUT_PROFILE=reverse
  assert_chosen fast '["self-hosted","fast-box"]' queue
  assert_log "all busy; queued on fast (capacity 8)"
  assert_calls "$STATUS_URL" 1
  assert_calls "$BACKUP_URL" 1
  assert_eq "backup log lines" "$(grep -c "read from backup" <<<"$log")" 1
}

test_backup_list_may_be_empty() {
  backup_case_setup '.targets.fast.status.backup_urls = []'
  run_action INPUT_CONFIG="$STUB_DIR/config.json"
  assert_chosen spare '["self-hosted","spare-box"]' idle
  assert_log "fast: skipped, its status endpoint did not answer (curl exit 6)"
}

test_fails_on_bad_backup_urls() {
  local bad
  for bad in "\"$BACKUP_URL\"" null '["ftp://x"]' "[\"$BACKUP_URL\", 3]"; do
    invalid_config ".targets.fast.status.backup_urls = $bad"
    assert_failed_with "targets.fast.status.backup_urls must be an array of http(s) URLs"
  done
}

test_fails_on_backup_urls_without_a_url() {
  invalid_config ".targets.fast.status = {backup_urls: [\"$BACKUP_URL\"]}"
  assert_failed_with "targets.fast.status.url must be an http(s) URL"
}
