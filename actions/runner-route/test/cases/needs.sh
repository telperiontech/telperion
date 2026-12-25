# shellcheck shell=bash disable=SC2034,SC2154 # variables shared between the test files
# Needs and offers: the rows of the README's decision table, and what is better within a row.
# platform_config: laptop (status at STATUS_URL, accept .power == "ac"), desktop (status at
# DESKTOP_URL, backup at DESKTOP_BACKUP_URL); hosted linux and macos; when_busy "queue" with a quota.

DESKTOP_URL="https://desktop.example.test/status.json"
DESKTOP_BACKUP_URL="https://desktop-backup.example.test/status.json"
LINUX='["self-hosted","desktop-box"]'
ANDROID='["self-hosted","desktop-box-android"]'
LAPTOP='["self-hosted","laptop-box"]'
XCODE='["self-hosted","laptop-box-xcode"]'

# platform_config [<jq filter on the config>]: writes $STUB_DIR/config.json.
platform_config() {
  jq -n --arg laptop "$STATUS_URL" --arg desktop "$DESKTOP_URL" --arg backup "$DESKTOP_BACKUP_URL" '{
      fallback: "ubuntu-latest", when_busy: "queue", fallback_quota: {included_usd: 12},
      hosted: {
        macos: {runs_on: "macos-26", offers: ["macos", "arm64", "xcode"], usd_per_minute: 0.062},
        linux: {runs_on: "ubuntu-latest", offers: ["linux", "amd64", "android"], usd_per_minute: 0.006}
      },
      targets: {
        laptop: {labels: ["self-hosted", "laptop-box"], status: {url: $laptop, accept: ".power == \"ac\""}},
        desktop: {labels: ["self-hosted", "desktop-box"], status: {url: $desktop, backup_urls: [$backup]}}
      },
      profiles: {default: ["laptop", "desktop"], image: ["desktop", "laptop"]}
    } | '"${1:-.}" >"$STUB_DIR/config.json"
}

# group <name> <label> <offers> <busy> <limit> [<scope>:<ready> ...]: one group of a status.
group() {
  local name="$1" label="$2" offers="$3" busy="$4" limit="$5"
  shift 5
  jq -nc --arg n "$name" --arg l "$label" --arg o "$offers" --argjson b "$busy" --argjson m "$limit" '
    {name: $n, labels: ["self-hosted", $l], offers: ($o | split(" ")), busy: $b, limit: $m}
    + if $ARGS.positional == [] then {} else
        {serves: ($ARGS.positional | map(split(":") | {scope: .[0], ready: (.[1] == "true")}))} end' --args "$@"
}

# machine <url> <age> <busy> <capacity> <power> <group JSON>...: a status with these groups.
machine() {
  local url="$1" age="$2" busy="$3" capacity="$4" power="$5" file
  shift 5
  file="machine-$(grep -c . "$STUB_DIR/routes").json"
  jq -s --argjson t "$(($(date +%s) - age))" --argjson b "$busy" --argjson c "$capacity" --arg p "$power" \
    '{time: $t, power: $p, busy: $b, capacity: $c, groups: .}' <<<"$*" >"$STUB_DIR/$file"
  route "$url" "$file"
}

# laptop <age> <linux busy> <xcode busy> [<power>]: 4 slots, of which macOS may use 2.
laptop() {
  machine "$STATUS_URL" "$1" $(($2 + $3)) 4 "${4:-ac}" \
    "$(group linux laptop-box "linux arm64" "$2" 4)" "$(group xcode laptop-box-xcode "macos arm64 xcode xcode-27" "$3" 2)"
}

# desktop <age> <linux busy> <android busy>: 6 slots, linux may use 4, android 2.
desktop() {
  machine "$DESKTOP_URL" "$1" $(($2 + $3)) 6 ac \
    "$(group linux desktop-box "linux amd64" "$2" 4)" "$(group android desktop-box-android "linux amd64 android" "$3" 2)"
}

# quota <room|full>: what is left of the hosted quota.
quota() {
  serve_usage "$(usage_item app "Actions Linux" "$([ "$1" = room ] && echo 100 || echo 2000)" 0.006)"
  serve_public_repos
}

# platform_run <needs> [VAR=value ...]
platform_run() {
  local needs="$1"
  shift
  [ -f "$STUB_DIR/config.json" ] || platform_config
  serve_runners
  run_action INPUT_CONFIG="$STUB_DIR/config.json" INPUT_NEEDS="$needs" "$@"
}

test_needs_default_to_linux() {
  laptop 5 0 0
  desktop 5 0 0
  platform_run ""
  assert_chosen laptop "$LAPTOP" idle
  assert_eq group "$out_group" linux
  assert_eq "billing calls" "$(grep -c '/settings/billing/' "$STUB_DIR/calls")" 0
}

test_needs_row_1_a_free_group_that_offers_them_all() {
  laptop 5 0 0
  desktop 5 0 0
  platform_run "linux, android"
  assert_chosen desktop "$ANDROID" idle
  assert_eq group "$out_group" android
  assert_log "laptop/linux: skipped, it does not offer android"
  platform_run "$(printf 'xcode-27\n')"
  assert_chosen laptop "$XCODE" idle
}

test_needs_an_ordinary_job_leaves_the_special_runner_alone() {
  laptop 5 4 0
  desktop 5 3 0
  platform_run linux
  assert_chosen desktop "$LINUX" idle
  assert_log "desktop/android: has room, but another one is a better match"
}

test_needs_an_ordinary_job_takes_a_special_runner_when_no_plain_one_is_free() {
  laptop 5 4 0
  desktop 5 4 0
  platform_run linux
  assert_chosen desktop "$ANDROID" idle
}

test_needs_profile_order_decides_between_equals() {
  laptop 5 0 0
  desktop 5 0 0
  platform_run linux INPUT_PROFILE=image
  assert_chosen desktop "$LINUX" idle
}

test_needs_the_machine_limits_a_group_with_room() {
  machine "$DESKTOP_URL" 5 6 6 ac "$(group android desktop-box-android "linux android" 1 2)"
  quota full
  platform_run android
  assert_chosen desktop "$ANDROID" queue
  assert_log "queued on desktop/android (capacity 2)"
}

test_needs_the_group_limits_a_machine_with_room() {
  desktop 5 0 2
  quota full
  platform_run android
  assert_chosen desktop "$ANDROID" queue
}

test_needs_row_2_a_hosted_runner_while_the_quota_has_room() {
  desktop 5 0 2
  quota room
  platform_run "linux android"
  assert_chosen linux '"ubuntu-latest"' fallback
  assert_eq group "$out_group" ""
  assert_log "all busy, and the hosted quota has room: linux"
}

test_needs_a_hosted_runner_must_offer_them() {
  laptop 5 0 2
  quota room
  platform_run xcode-27
  assert_chosen laptop "$XCODE" queue
  assert_eq "billing calls" "$(grep -c '/settings/billing/' "$STUB_DIR/calls")" 0
  platform_run xcode
  assert_chosen macos '"macos-26"' fallback
}

test_needs_the_cheapest_hosted_runner_wins() {
  quota room
  platform_config '.hosted.macos.offers += ["linux"]'
  platform_run linux
  assert_chosen linux '"ubuntu-latest"' fallback
}

test_needs_row_3_the_busy_machine_with_the_highest_limit() {
  laptop 5 4 0
  desktop 5 4 2
  quota full
  platform_run linux
  assert_chosen laptop "$LAPTOP" queue
  assert_log "all busy; queued on laptop/linux (capacity 4)"
  platform_config '.targets.laptop.status += {free: "0", capacity: "3"}'
  platform_run linux
  assert_chosen desktop "$LINUX" queue
}

test_needs_row_3_before_row_4() {
  laptop 5000 0 0
  desktop 5 4 2
  quota full
  platform_run linux
  assert_chosen desktop "$LINUX" queue
}

test_needs_row_4_waits_for_a_machine_that_is_off() {
  laptop 5000 0 0
  desktop 5 0 0
  platform_run xcode-27
  assert_chosen laptop "$XCODE" queue
  assert_log "queued on laptop/xcode, which is off: the job waits until it is back"
  assert_no_log "::warning"
}

test_needs_a_machine_without_an_autoscaler_is_off() {
  machine "$STATUS_URL" 5 0 0 ac "$(group linux laptop-box linux 0 9 acme:false)"
  desktop 5 4 2
  quota full
  platform_run linux
  assert_chosen desktop "$LINUX" queue
  assert_log "laptop/linux: skipped, its status shows no free capacity (free 0 of 0)"
}

test_needs_row_5_a_refused_machine_comes_last() {
  laptop 5 0 0 battery
  desktop 5000 0 0
  quota full
  platform_run linux
  assert_chosen desktop "$LINUX" queue
  platform_run xcode-27
  assert_chosen laptop "$XCODE" queue
  assert_log '::warning title=runner-route::no matching machine takes jobs now; queued on laptop/xcode although its status does not pass the accept rule .power == "ac"'
}

test_needs_row_6_a_hosted_runner_without_room() {
  quota full
  platform_config '.profiles.default = []'
  platform_run linux
  assert_chosen linux '"ubuntu-latest"' fallback
  assert_log "GitHub may refuse to start it"
}

test_needs_row_7_fails_when_nobody_offers_them() {
  laptop 5 0 0
  desktop 5 0 0
  platform_run "linux xcode-99"
  assert_failed_with '::error title=runner-route::nothing offers "xcode-99"; offered: laptop/linux (linux arm64), '
  assert_eq outputs "$out_runner" ""
  platform_run "android xcode"
  assert_failed_with 'nothing offers "android", "xcode" together'
}

test_needs_the_failure_says_what_could_not_be_read() {
  platform_run xcode-27
  assert_failed_with 'nothing offers "xcode-27"'
  assert_log "the offers of laptop, desktop could not be read"
}

test_needs_without_a_quota_a_busy_machine_comes_before_a_hosted_runner() {
  platform_config 'del(.fallback_quota)'
  desktop 5 0 2
  platform_run android
  assert_chosen desktop "$ANDROID" queue
}

test_needs_without_a_quota_a_hosted_runner_comes_before_a_machine_that_is_off() {
  platform_config 'del(.fallback_quota)'
  desktop 5000 0 0
  platform_run android
  assert_chosen linux '"ubuntu-latest"' fallback
}

test_needs_with_when_busy_fallback_wait_when_no_hosted_runner_fits() {
  platform_config 'del(.fallback_quota) | .when_busy = "fallback"'
  laptop 5 2 2
  desktop 5 4 2
  platform_run linux
  assert_chosen linux '"ubuntu-latest"' fallback
  platform_run xcode-27
  assert_chosen laptop "$XCODE" queue
}

test_needs_a_group_that_does_not_serve_the_repository_is_out() {
  machine "$DESKTOP_URL" 5 0 6 ac "$(group android desktop-box-android "linux android" 0 2 alice/app:true ACME:true)"
  platform_run android
  assert_chosen desktop "$ANDROID" idle
  as_user bob tool
  platform_config '.hosted = {}'
  platform_run android
  assert_failed_with '"android" is offered, but not to this repository or its owner'
}

test_needs_a_scale_set_that_is_not_ready_is_off() {
  machine "$DESKTOP_URL" 5 0 6 ac "$(group android desktop-box-android "linux android" 0 2 acme:false alice/app:true)"
  quota full
  platform_run android
  assert_chosen desktop "$ANDROID" queue
  assert_log "which is off: the job waits until it is back (its autoscaler is not ready for acme)"
}

test_needs_offers_of_an_old_answer_and_room_of_a_fresh_backup() {
  machine "$DESKTOP_URL" 5000 6 6 ac "$(group android desktop-box-android "linux android" 2 2 acme:false)" \
    "$(group gpu desktop-box-gpu "linux gpu" 0 2 alice:true)"
  jq -n --argjson t "$(date +%s)" '{time: $t, power: "ac", busy: 5, capacity: 6}' >"$STUB_DIR/backup.json"
  route "$DESKTOP_BACKUP_URL" backup.json
  platform_run android
  assert_chosen desktop "$ANDROID" idle
  assert_log "desktop: status read from backup 1, because its status is 500"
  platform_run gpu
  assert_failed_with '"gpu" is offered, but not to this repository or its owner'

  jq -n --argjson t "$(date +%s)" '{time: $t, power: "ac", busy: 6, capacity: 6}' >"$STUB_DIR/backup.json"
  quota full
  platform_run android
  assert_chosen desktop "$ANDROID" queue
  assert_log "all busy; queued on desktop/android (capacity 2)"
}

test_needs_groups_of_a_fresh_backup_replace_older_ones() {
  machine "$DESKTOP_URL" 5000 0 6 ac "$(group old desktop-box-old "linux old" 0 2)"
  machine "$DESKTOP_BACKUP_URL" 5 0 6 ac "$(group android desktop-box-android "linux android" 0 2)"
  platform_run android
  assert_chosen desktop "$ANDROID" idle
  platform_run old
  assert_failed_with 'nothing offers "old"'
}

test_needs_groups_from_the_config_when_no_status_has_them() {
  platform_config '.targets.desktop.status.free = ".capacity - .busy" | .targets.desktop.groups = [
    {name: "linux", labels: ["self-hosted", "desktop-box"], offers: ["linux"]},
    {name: "android", labels: ["self-hosted", "desktop-box-android"], offers: ["linux", "android"], limit: 1}]'
  jq -n --argjson t "$(date +%s)" '{time: $t, busy: 5, capacity: 6}' >"$STUB_DIR/plain.json"
  route "$DESKTOP_URL" plain.json
  platform_run android
  assert_chosen desktop "$ANDROID" idle
}

test_needs_groups_from_the_config_with_listed_runners() {
  platform_config '.targets.desktop |= (del(.status) | .groups = [
    {name: "linux", labels: ["self-hosted", "desktop-box"], offers: ["linux"]},
    {name: "android", labels: ["self-hosted", "desktop-box-android"], offers: ["linux", "android"]}])'
  runner a online busy self-hosted desktop-box
  runner b online idle self-hosted desktop-box-android
  platform_run android
  assert_chosen desktop "$ANDROID" idle
  platform_run linux
  assert_chosen desktop "$ANDROID" idle
}

test_needs_linux_with_nothing_readable_queues_on_the_first_target() {
  quota full
  platform_run linux
  assert_chosen laptop "$LAPTOP" queue
}

test_needs_a_malformed_group_is_left_out() {
  machine "$DESKTOP_URL" 5 0 6 ac '{"name": "x", "labels": "desktop-box", "offers": ["android"]}' '"y"' \
    "$(group android desktop-box-android "linux android" 0 2)"
  platform_run android
  assert_chosen desktop "$ANDROID" idle
}

test_fails_on_a_need_that_is_no_name() {
  platform_run 'linux Xcode'
  assert_failed_with 'needs has a name that is not made of a-z, 0-9, ".", "_" and "-": Xcode'
}
