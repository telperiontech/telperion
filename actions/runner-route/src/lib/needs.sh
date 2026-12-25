# shellcheck shell=bash
# What the job needs: plain names, matched exactly against what the groups offer.

# Prints the names in $1 (separated by spaces, commas or line breaks) as a JSON array without
# duplicates; ["linux"] when there are none. Fails the action on a name that cannot be offered.
needs_parse() {
  local needs bad
  needs="$(jq -Rsc '[splits("[\\s,]+") | select(. != "")]
    | reduce .[] as $n ([]; if index([$n]) then . else . + [$n] end)
    | if . == [] then ["linux"] else . end' <<<"$1")"
  bad="$(jq -r "$OFFER_NAME_JQ"' map(select(offer_ok | not)) | join(", ")' <<<"$needs")"
  [ -z "$bad" ] || die "needs has a name that is not made of a-z, 0-9, \".\", \"_\" and \"-\": $bad"
  printf '%s\n' "$needs"
}
