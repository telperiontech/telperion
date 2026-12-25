# shellcheck shell=bash
# A target's optional status endpoint: {"url": "...", "backup_urls": ["..."], "max_age": <seconds>,
# "accept": "<jq expression>"}. config_load puts url and backup_urls into one list, `urls`.

# Checks status $1 (a JSON object as config_load leaves it) of target $3, keeping the answer
# in file $2. Asks the addresses in order until one gives a usable status (see status_read);
# that one is final, whatever `accept` says about it. Prints nothing and succeeds when there
# is one and `accept` is true on it; else prints why not and fails. Never fails the action.
# The log names an address by its place in backup_urls: a job log can be public, a URL not.
status_check() {
  local status="$1" body="$2" name="$3" max_age accept url reason failed="" backup=0
  max_age="$(jq -r .max_age <<<"$status")"
  accept="$(jq -r .accept <<<"$status")"

  while IFS= read -r url; do
    if reason="$(status_read "$url" "$max_age" "$body")"; then
      [ -z "$failed" ] || log_info "  $name: status read from backup $backup, because $failed"
      status_accepted "$accept" "$body"
      return
    fi
    failed+="${failed:+; backup $backup: }$reason"
    backup=$((backup + 1))
  done < <(jq -r '.urls[]' <<<"$status")

  printf '%s\n' "$failed"
  return 1
}

# Reads the status at URL $1 into file $3. Prints nothing and succeeds when it is usable: the
# URL answers 200 within RUNNER_ROUTE_STATUS_TIMEOUT seconds (default 5) with a JSON object
# whose `time` (unix seconds) is at most $2 seconds away from now. Else prints why not and fails.
status_read() {
  local url="$1" max_age="$2" body="$3" code rc=0 age
  rm -f "$body" # an earlier address may have left its answer
  code="$(curl -sS --max-time "${RUNNER_ROUTE_STATUS_TIMEOUT:-5}" -o "$body" -w '%{http_code}' "$url" 2>/dev/null)" || rc=$?
  if [ "$rc" -ne 0 ]; then
    printf 'its status endpoint did not answer (curl exit %s)\n' "$rc"
    return 1
  fi
  if [ "$code" != "200" ]; then
    printf 'its status endpoint answered HTTP %s\n' "$code"
    return 1
  fi
  # Slurped, because jq 1.6 exits with 0 on an empty file even with -e.
  if ! jq -es 'length == 1 and (.[0] | type == "object")' "$body" >/dev/null 2>&1; then
    printf 'its status is not a JSON object\n'
    return 1
  fi

  if ! age="$(jq -er --argjson now "$(date +%s)" '.time | numbers | $now - . | floor' "$body" 2>/dev/null)" || [ -z "$age" ]; then
    printf 'its status has no numeric time\n'
    return 1
  fi
  if [ "$age" -gt "${max_age%.*}" ] || [ "$age" -lt "-${max_age%.*}" ]; then
    printf 'its status is %ss old (max_age %s)\n' "$age" "$max_age"
    return 1
  fi
}

# Succeeds when the accept rule $1 is true on the status in file $2; else prints that it is
# not and fails.
status_accepted() {
  if ! jq -e "($1) == true" "$2" >/dev/null 2>&1; then
    printf 'its status does not pass the accept rule %s\n' "$1"
    return 1
  fi
}
