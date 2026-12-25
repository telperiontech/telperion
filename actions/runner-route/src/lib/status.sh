# shellcheck shell=bash
# A target's optional status endpoint: {"url": "...", "backup_urls": ["..."], "max_age": <seconds>,
# "accept": "<jq expression>"}. config_load puts url and backup_urls into one list, `urls`.

# Asks the addresses of status $1 (a JSON object as config_load leaves it) of target $3 in
# order until one gives a usable status (see status_read), and keeps, next to each other:
#   $2.json         the usable status; missing when no address gave one
#   $2.groups.json  {"fresh": <bool>, "groups": [...]}: the groups of the usable status, else
#                   of the first answer that had some, however old: an old answer still tells
#                   what the machine offers; missing when no answer had groups
# Prints why there is no usable status and fails, or prints nothing and succeeds.
# The log names an address by its place in backup_urls: a job log can be public, a URL not.
status_collect() {
  local status="$1" out="$2" name="$3" max_age url reason failed="" backup=0
  max_age="$(jq -r .max_age <<<"$status")"

  while IFS= read -r url; do
    if reason="$(status_read "$url" "$max_age" "$out.json")"; then
      status_groups "$out.json" true >"$out.answer" && mv "$out.answer" "$out.groups.json"
      [ -z "$failed" ] || log_info "  $name: status read from backup $backup, because $failed"
      return 0
    fi
    [ -f "$out.groups.json" ] || ! status_groups "$out.json" false >"$out.answer" || mv "$out.answer" "$out.groups.json"
    failed+="${failed:+; backup $backup: }$reason"
    backup=$((backup + 1))
  done < <(jq -r '.urls[]' <<<"$status")

  rm -f "$out.json"
  printf '%s\n' "$failed"
  return 1
}

# Reads the status at URL $1 into file $3. Prints nothing and succeeds when it is usable: the
# URL answers 200 within RUNNER_ROUTE_STATUS_TIMEOUT seconds (default 5) with a JSON object
# whose `time` (unix seconds) is at most $2 seconds away from now. Else prints why not and
# fails; the file is then still there if it is a JSON object with an old `time`.
status_read() {
  local url="$1" max_age="$2" body="$3" code rc=0 age
  rm -f "$body" # an earlier address may have left its answer
  code="$(curl -sS --max-time "${RUNNER_ROUTE_STATUS_TIMEOUT:-5}" -o "$body" -w '%{http_code}' "$url" 2>/dev/null)" || rc=$?
  if [ "$rc" -ne 0 ]; then
    rm -f "$body"
    printf 'its status endpoint did not answer (curl exit %s)\n' "$rc"
    return 1
  fi
  if [ "$code" != "200" ]; then
    rm -f "$body"
    printf 'its status endpoint answered HTTP %s\n' "$code"
    return 1
  fi
  # Slurped, because jq 1.6 exits with 0 on an empty file even with -e.
  if ! jq -es 'length == 1 and (.[0] | type == "object")' "$body" >/dev/null 2>&1; then
    rm -f "$body"
    printf 'its status is not a JSON object\n'
    return 1
  fi

  if ! age="$(jq -er --argjson now "$(date +%s)" '.time | numbers | $now - . | floor' "$body" 2>/dev/null)" || [ -z "$age" ]; then
    rm -f "$body"
    printf 'its status has no numeric time\n'
    return 1
  fi
  if [ "$age" -gt "${max_age%.*}" ] || [ "$age" -lt "-${max_age%.*}" ]; then
    printf 'its status is %ss old (max_age %s)\n' "$age" "$max_age"
    return 1
  fi
}

# Prints {"fresh": $2, "groups": [...]} for the status in file $1; fails when it has none. A
# group without a name, labels or offers of the right type is left out.
status_groups() {
  [ -f "$1" ] || return 1
  jq -ce --argjson fresh "$2" '
    def strings_ok: type == "array" and length > 0 and all(.[]; type == "string" and length > 0);
    .groups | arrays
    | {fresh: $fresh, groups: map(select(type == "object" and (.name | type) == "string"
        and (.labels | strings_ok) and (.offers | strings_ok)))}' "$1"
}
