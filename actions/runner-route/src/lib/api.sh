# shellcheck shell=bash
# Calls to the GitHub REST API with the action's token.

# Writes the Authorization header for token $1 to file $2 (mode 600). The token goes to
# curl in this file, not on its command line, where other processes would see it.
api_auth_header() {
  : >"$2"
  chmod 600 "$2"
  printf 'Authorization: Bearer %s\n' "$1" >"$2"
}

# GETs URL $2 with the header file $1, writing the body to file $3. Prints the HTTP
# code; fails with curl's exit code when there is no answer.
api_get() {
  curl -sS --max-time 15 -o "$3" -w '%{http_code}' \
    -H @"$1" \
    -H 'Accept: application/vnd.github+json' \
    -H 'X-GitHub-Api-Version: 2022-11-28' \
    "$2"
}
