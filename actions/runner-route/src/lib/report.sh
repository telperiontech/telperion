# shellcheck shell=bash
# Telling a panel what was decided (`report_url`), so that it can show why a job waits.

# Posts the decision $2 (JSON) to URL $1; nothing to do without a URL. It sends no token, waits
# RUNNER_ROUTE_REPORT_TIMEOUT seconds at most (default 2), and a failure is one line in the log.
report_decision() {
  local url="$1" code rc=0
  [ -n "$url" ] || return 0
  code="$(curl -sS --max-time "${RUNNER_ROUTE_REPORT_TIMEOUT:-2}" -o /dev/null -w '%{http_code}' \
    -H 'Content-Type: application/json' --data-binary "$2" "$url" 2>/dev/null)" || rc=$?
  [ "$rc" -eq 0 ] || { log_info "  the decision could not be reported (curl exit $rc)"; return 0; }
  case "$code" in
    2??) ;;
    *) log_info "  the decision could not be reported (HTTP $code)" ;;
  esac
}
