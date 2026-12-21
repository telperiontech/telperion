# shellcheck shell=bash disable=SC2034,SC2154 # variables shared between the test files
# Autoscaled targets: room from the status's `free` and `capacity` rules, not the runner list.
# scaled_config: fast (status at STATUS_URL, accept .power == "ac", free .capacity - .busy),
# spare (status at SPARE_STATUS_URL, free .capacity - .busy); fallback ubuntu-latest.

SPARE_STATUS_URL="https://spare.example.test/status.json"

# scaled_config [<jq filter on the config>]: writes $STUB_DIR/config.json.
scaled_config() {
  jq --arg spare "$SPARE_STATUS_URL" '
    .targets.fast.status.free = ".capacity - .busy"
    | .targets.spare.status = {url: $spare, free: ".capacity - .busy"}
    | '"${1:-.}" "$FIXTURES/config.json" >"$STUB_DIR/config.json"
}

# spare_status <age in seconds> <extra JSON fields>: the status of spare at SPARE_STATUS_URL.
spare_status() {
  jq -n --argjson t "$(($(date +%s) - $1))" --argjson extra "$2" '{time: $t} + $extra' >"$STUB_DIR/spare-status.json"
  route "$SPARE_STATUS_URL" spare-status.json
}

test_scaled_free_capacity_is_idle_without_listed_runners() {
  serve_runners
  status 10 '{"power": "ac", "busy": 3, "capacity": 8}'
  scaled_config
  run_action INPUT_CONFIG="$STUB_DIR/config.json"
  assert_chosen fast '["self-hosted","fast-box"]' idle
}

test_scaled_full_target_is_skipped() {
  serve_runners
  status 10 '{"power": "ac", "busy": 8, "capacity": 8}'
  spare_status 10 '{"busy": 1, "capacity": 6}'
  scaled_config
  run_action INPUT_CONFIG="$STUB_DIR/config.json"
  assert_chosen spare '["self-hosted","spare-box"]' idle
  assert_log "fast: skipped, its status shows no free capacity (free 0 of 8)"
}

test_scaled_ignores_idle_listed_runners() {
  runner a online idle self-hosted fast-box
  serve_runners
  status 10 '{"power": "ac", "busy": 2, "capacity": 2}'
  spare_status 10 '{"busy": 6, "capacity": 6}'
  scaled_config
  run_action INPUT_CONFIG="$STUB_DIR/config.json"
  assert_chosen fallback '"ubuntu-latest"' fallback
}

test_scaled_needs_the_accept_rule() {
  serve_runners
  status 10 '{"power": "battery", "busy": 0, "capacity": 8}'
  spare_status 10 '{"busy": 0, "capacity": 6}'
  scaled_config
  run_action INPUT_CONFIG="$STUB_DIR/config.json"
  assert_chosen spare '["self-hosted","spare-box"]' idle
  assert_log 'fast: skipped, its status does not pass the accept rule .power == "ac"'
}

test_scaled_needs_a_fresh_status() {
  serve_runners
  status 300 '{"power": "ac", "busy": 0, "capacity": 8}'
  spare_status 10 '{"busy": 0, "capacity": 6}'
  scaled_config
  run_action INPUT_CONFIG="$STUB_DIR/config.json"
  assert_chosen spare '["self-hosted","spare-box"]' idle
  assert_log "s old (max_age 120)"
}

test_scaled_skips_a_status_without_the_numbers() {
  serve_runners
  status 10 '{"power": "ac"}'
  spare_status 10 '{"busy": 0, "capacity": 6}'
  scaled_config
  run_action INPUT_CONFIG="$STUB_DIR/config.json"
  assert_chosen spare '["self-hosted","spare-box"]' idle
  assert_log "fast: skipped, its status gives no number for the free rule .capacity - .busy"
}

test_scaled_reads_a_custom_capacity_rule() {
  serve_runners
  status 10 '{"power": "ac", "jobs": {"running": 2, "max": 2}}'
  spare_status 10 '{"busy": 6, "capacity": 6}'
  scaled_config '.when_busy = "queue"
    | .targets.fast.status.free = ".jobs.max - .jobs.running"
    | .targets.fast.status.capacity = ".jobs.max * 5"'
  run_action INPUT_CONFIG="$STUB_DIR/config.json"
  assert_chosen fast '["self-hosted","fast-box"]' queue
  assert_log "all busy; queued on fast (capacity 10)"
}

test_scaled_queue_weighs_by_capacity() {
  serve_runners
  status 10 '{"power": "ac", "busy": 2, "capacity": 2}'
  spare_status 10 '{"busy": 6, "capacity": 6}'
  scaled_config '.when_busy = "queue"'
  run_action INPUT_CONFIG="$STUB_DIR/config.json"
  assert_chosen spare '["self-hosted","spare-box"]' queue
  assert_log "all busy; queued on spare (capacity 6)"
}

test_scaled_queue_mixes_capacity_and_online_runners() {
  runner b online busy self-hosted spare-box
  runner c online busy self-hosted spare-box
  runner d online busy self-hosted spare-box
  serve_runners
  status 10 '{"power": "ac", "busy": 2, "capacity": 2}'
  scaled_config '.when_busy = "queue" | del(.targets.spare.status)'
  run_action INPUT_CONFIG="$STUB_DIR/config.json"
  assert_chosen spare '["self-hosted","spare-box"]' queue
  assert_log "all busy; queued on spare (3 online runner(s))"
}

test_scaled_queue_skips_zero_capacity() {
  serve_runners
  status 10 '{"power": "ac", "busy": 0, "capacity": 0}'
  spare_status 10 '{"busy": 0, "capacity": 0}'
  scaled_config '.when_busy = "queue"'
  run_action INPUT_CONFIG="$STUB_DIR/config.json"
  assert_chosen fallback '"ubuntu-latest"' fallback
  assert_log "no target has an online runner or capacity to queue on: fallback"
}

test_scaled_full_targets_use_the_quota_first() {
  serve_runners
  status 10 '{"power": "ac", "busy": 2, "capacity": 2}'
  spare_status 10 '{"busy": 6, "capacity": 6}'
  serve_usage "$(usage_item app-one "Actions Linux" 100 0.006)"
  serve_public_repos
  scaled_config '.when_busy = "queue" | .fallback_quota = {included_usd: 12}'
  run_action INPUT_CONFIG="$STUB_DIR/config.json"
  assert_chosen fallback '"ubuntu-latest"' fallback
  assert_log "all busy, and the hosted quota has room: fallback"
}

test_fails_on_a_bad_free_rule() {
  invalid_config '.targets.fast.status.free = 3 | .targets.spare.status = {url: "https://x.example.test", capacity: ".capacity"}'
  assert_failed_with "targets.fast.status.free must be a jq expression in a string"
  assert_log "targets.spare.status.capacity needs status.free"
}

test_fails_on_a_free_rule_that_does_not_compile() {
  invalid_config '.targets.fast.status.free = ".capacity -"'
  assert_failed_with "targets.fast.status.free is not a jq expression: .capacity -"
}
