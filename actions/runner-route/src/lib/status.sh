# shellcheck shell=bash
# A target's optional status endpoint: {"url": "...", "max_age": <seconds>, "accept": "<jq expression>"}.

# Checks status $1 (a JSON object, defaults filled in) of a target, keeping the answer in
# file $2. Prints nothing and succeeds when the URL answers 200 within
# RUNNER_ROUTE_STATUS_TIMEOUT seconds (default 5) with a JSON object whose `time` (unix
# seconds) is at most max_age seconds away from now and on which `accept` is true.
# Else prints why not and fails. Never fails the action.
status_check() {
  local status="$1" body="$2" url max_age accept code rc age
  url="$(jq -r .url <<<"$status")"
  max_age="$(jq -r .max_age <<<"$status")"
  accept="$(jq -r .accept <<<"$status")"

  rc=0
  code="$(curl -sS --max-time "${RUNNER_ROUTE_STATUS_TIMEOUT:-5}" -o "$body" -w '%{http_code}' "$url" 2>/dev/null)" || rc=$?
  if [ "$rc" -ne 0 ]; then
    printf 'its status endpoint did not answer (curl exit %s)\n' "$rc"
    return 1
  fi
  if [ "$code" != "200" ]; then
    printf 'its status endpoint answered HTTP %s\n' "$code"
    return 1
  fi
  if ! jq -e 'type == "object"' "$body" >/dev/null 2>&1; then
    printf 'its status is not a JSON object\n'
    return 1
  fi

  if ! age="$(jq -er --argjson now "$(date +%s)" '.time | numbers | $now - . | floor' "$body" 2>/dev/null)"; then
    printf 'its status has no numeric time\n'
    return 1
  fi
  if [ "$age" -gt "${max_age%.*}" ] || [ "$age" -lt "-${max_age%.*}" ]; then
    printf 'its status is %ss old (max_age %s)\n' "$age" "$max_age"
    return 1
  fi

  if ! jq -e "($accept) == true" "$body" >/dev/null 2>&1; then
    printf 'its status does not pass the accept rule %s\n' "$accept"
    return 1
  fi
}
