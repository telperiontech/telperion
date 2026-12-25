# shellcheck shell=bash disable=SC2034,SC2154 # variables shared between the test files
# when_busy "queue" and fallback_quota: what happens when every target is busy.
# Fixture: default = [fast (status, accept .power == "ac"), spare], fallback ubuntu-latest.

test_queue_is_off_by_default() {
  runner a online busy self-hosted fast-box
  runner b online busy self-hosted spare-box
  serve_runners
  status 10 '{"power": "ac"}'
  run_action
  assert_chosen fallback '"ubuntu-latest"' fallback
  assert_log "no target qualifies: fallback"
}

test_queue_reports_decision_idle() {
  runner a online idle self-hosted fast-box
  serve_runners
  status 10 '{"power": "ac"}'
  queue_config '{"included_usd": 12}'
  run_action INPUT_CONFIG="$STUB_DIR/config.json"
  assert_chosen fast '["self-hosted","fast-box"]' idle
  assert_eq "billing calls" "$(grep -c '/settings/billing/' "$STUB_DIR/calls")" 0
}

test_queue_takes_the_target_with_the_most_online_runners() {
  runner a online busy self-hosted fast-box
  runner b online busy self-hosted spare-box
  runner c online busy self-hosted spare-box
  runner d offline idle self-hosted fast-box
  runner e offline idle self-hosted fast-box
  serve_runners
  status 10 '{"power": "ac"}'
  queue_config
  run_action INPUT_CONFIG="$STUB_DIR/config.json"
  assert_chosen spare '["self-hosted","spare-box"]' queue
  assert_log "all busy; queued on spare (2 online runner(s))"
}

test_queue_breaks_a_tie_by_profile_order() {
  runner a online busy self-hosted fast-box
  runner b online busy self-hosted spare-box
  serve_runners
  status 10 '{"power": "ac"}'
  queue_config
  run_action INPUT_CONFIG="$STUB_DIR/config.json"
  assert_chosen fast '["self-hosted","fast-box"]' queue
  run_action INPUT_CONFIG="$STUB_DIR/config.json" INPUT_PROFILE=reverse
  assert_chosen spare '["self-hosted","spare-box"]' queue
}

test_queue_needs_a_passing_status() {
  runner a online busy self-hosted fast-box
  runner b online busy self-hosted fast-box
  runner c online busy self-hosted spare-box
  serve_runners
  status 10 '{"power": "battery"}'
  queue_config
  run_action INPUT_CONFIG="$STUB_DIR/config.json"
  assert_chosen spare '["self-hosted","spare-box"]' queue
}

test_queue_asks_a_status_endpoint_once() {
  runner a online idle self-hosted fast-box
  runner b offline idle self-hosted spare-box
  serve_runners
  status 10 '{"power": "battery"}'
  queue_config
  run_action INPUT_CONFIG="$STUB_DIR/config.json"
  assert_chosen fallback '"ubuntu-latest"' fallback
  assert_eq "status calls" "$(grep -c "^$STATUS_URL" "$STUB_DIR/calls")" 1
}

test_queue_without_a_quota_falls_back_when_no_target_is_online() {
  runner a offline idle self-hosted fast-box
  serve_runners
  queue_config
  run_action INPUT_CONFIG="$STUB_DIR/config.json"
  assert_chosen fallback '"ubuntu-latest"' fallback
  assert_log "no target has an online runner or capacity to queue on: fallback"
}

test_quota_is_asked_when_no_target_is_online() {
  runner a offline idle self-hosted fast-box
  serve_runners
  serve_usage "$(usage_item app-one "Actions Linux" 100 0.006)"
  serve_public_repos
  queue_config '{"included_usd": 12}'
  run_action INPUT_CONFIG="$STUB_DIR/config.json"
  assert_chosen fallback '"ubuntu-latest"' fallback
  assert_log "no matching machine takes jobs now, and the hosted quota has room: fallback"
}

test_quota_without_room_queues_on_a_target_that_is_off() {
  runner a offline idle self-hosted fast-box
  serve_runners
  serve_usage "$(usage_item app-one "Actions Linux" 2000 0.006)"
  serve_public_repos
  queue_config '{"included_usd": 12}'
  run_action INPUT_CONFIG="$STUB_DIR/config.json"
  assert_chosen fast '["self-hosted","fast-box"]' queue
  assert_log "queued on fast, which is off: the job waits until it is back"
}

test_quota_with_room_falls_back() {
  runner b online busy self-hosted spare-box
  serve_runners
  serve_usage "$(usage_item app-one "Actions Linux" 500 0.006)" "$(usage_item app-two "Actions Linux" 300 0.006)"
  serve_public_repos open-lib
  queue_config '{"included_usd": 12, "reserve_usd": 1.2}'
  run_action INPUT_CONFIG="$STUB_DIR/config.json" INPUT_PROFILE=reverse
  assert_chosen fallback '"ubuntu-latest"' fallback
  assert_log "hosted quota: 4.8 of 12 USD used this month (reserve 1.2 USD): has room"
  assert_log "all busy, and the hosted quota has room: fallback"
}

test_quota_without_room_queues() {
  runner b online busy self-hosted spare-box
  serve_runners
  serve_usage "$(usage_item app-one "Actions Linux" 1700 0.006)" "$(usage_item app-two "Actions Linux" 150 0.006)"
  serve_public_repos open-lib
  queue_config '{"included_usd": 12, "reserve_usd": 1.2}'
  run_action INPUT_CONFIG="$STUB_DIR/config.json" INPUT_PROFILE=reverse
  assert_chosen spare '["self-hosted","spare-box"]' queue
  assert_log "hosted quota: 11.1 of 12 USD used this month (reserve 1.2 USD): no room"
}

test_quota_leaves_out_public_repositories_and_storage() {
  runner b online busy self-hosted spare-box
  serve_runners
  serve_usage "$(usage_item open-lib "Actions Linux" 5000 0.006)" "$(usage_item app-one "Actions Linux" 100 0.006)" \
    "$(jq -c '.sku = "Actions storage" | .unitType = "GigabyteHours" | .grossAmount = 50' <<<"$(usage_item app-one x 1 1)")"
  serve_public_repos open-lib
  queue_config '{"included_usd": 12}'
  run_action INPUT_CONFIG="$STUB_DIR/config.json" INPUT_PROFILE=reverse
  assert_chosen fallback '"ubuntu-latest"' fallback
  assert_log "hosted quota: 0.6 of 12 USD used"
}

test_quota_counts_each_sku_at_its_price() {
  runner b online busy self-hosted spare-box
  serve_runners
  serve_usage "$(usage_item app-one "Actions Linux" 1000 0.006)" "$(usage_item app-two "Actions Linux ARM" 1000 0.005)"
  serve_public_repos
  queue_config '{"included_usd": 12, "reserve_usd": 1.2}'
  run_action INPUT_CONFIG="$STUB_DIR/config.json" INPUT_PROFILE=reverse
  assert_chosen spare '["self-hosted","spare-box"]' queue
  assert_log "hosted quota: 11 of 12 USD used"
}

test_quota_reads_every_page_of_public_repositories() {
  runner b online busy self-hosted spare-box
  serve_runners
  local names=()
  for i in $(seq 1 120); do names+=("open-$i"); done
  serve_usage "$(usage_item open-120 "Actions Linux" 5000 0.006)"
  serve_public_repos "${names[@]}"
  queue_config '{"included_usd": 12}'
  run_action INPUT_CONFIG="$STUB_DIR/config.json" INPUT_PROFILE=reverse
  assert_chosen fallback '"ubuntu-latest"' fallback
  assert_eq "repo pages read" "$(grep -c '/repos?type=public' "$STUB_DIR/calls")" 2
}

test_quota_counts_as_used_up_when_the_usage_is_refused() {
  runner b online busy self-hosted spare-box
  serve_runners
  printf '{"message": "Resource not accessible by personal access token"}' >"$STUB_DIR/403.json"
  route "$USAGE_URL_BASE?year=$(date -u +%Y)&month=$((10#$(date -u +%m)))" 403.json 403
  queue_config '{"included_usd": 12}'
  run_action INPUT_CONFIG="$STUB_DIR/config.json" INPUT_PROFILE=reverse
  assert_chosen spare '["self-hosted","spare-box"]' queue
  assert_log "::warning title=runner-route::could not read the billing usage of acme (HTTP 403)"
  assert_log "Administration: read"
}

test_quota_counts_as_used_up_when_the_usage_is_unreachable() {
  runner b online busy self-hosted spare-box
  serve_runners
  queue_config '{"included_usd": 12}'
  run_action INPUT_CONFIG="$STUB_DIR/config.json" INPUT_PROFILE=reverse
  assert_chosen spare '["self-hosted","spare-box"]' queue
  assert_log "could not read the billing usage of acme (curl exit 6)"
}

test_quota_counts_as_used_up_without_the_public_repositories() {
  runner b online busy self-hosted spare-box
  serve_runners
  serve_usage "$(usage_item app-one "Actions Linux" 10 0.006)"
  queue_config '{"included_usd": 12}'
  run_action INPUT_CONFIG="$STUB_DIR/config.json" INPUT_PROFILE=reverse
  assert_chosen spare '["self-hosted","spare-box"]' queue
  assert_log "could not list the public repositories of acme"
}

test_quota_sends_the_token_to_the_billing_api() {
  runner b online busy self-hosted spare-box
  serve_runners
  serve_usage "$(usage_item app-one "Actions Linux" 10 0.006)"
  serve_public_repos
  queue_config '{"included_usd": 12}'
  run_action INPUT_CONFIG="$STUB_DIR/config.json" INPUT_PROFILE=reverse
  assert_eq "billing call with token" "$(grep -c '/settings/billing/usage.* auth=yes' "$STUB_DIR/calls")" 1
  assert_no_log "$TOKEN"
}

test_fails_on_an_unknown_when_busy() {
  invalid_config '.when_busy = "wait"'
  assert_failed_with 'when_busy must be "fallback" or "queue"'
}

test_fails_on_a_fallback_quota_without_queue() {
  invalid_config '.fallback_quota = {included_usd: 12}'
  assert_failed_with 'fallback_quota needs when_busy "queue"'
}

test_fails_on_a_bad_fallback_quota() {
  invalid_config '.when_busy = "queue" | .fallback_quota = {reserve_usd: -1}'
  assert_failed_with "fallback_quota.included_usd must be a number of USD (0 or more)"
  assert_log "fallback_quota.reserve_usd must be a number of USD (0 or more)"
}
