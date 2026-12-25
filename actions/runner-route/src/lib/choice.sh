# shellcheck shell=bash
# Which candidate gets the job. A candidate is a group (groups.sh) or a GitHub-hosted runner
# (hosted.sh); both are put into one list, and the smallest of
#   [rank, price, offers not asked for, -weight, order]
# wins. The ranks are the rows of the decision table in the README:
#   1  a free group
#   2  a hosted runner with room; 3.5 when jobs queue and no quota is configured
#   3  a busy group         4  a group that is off
#   5  a group whose accept rule says no
#   6  a hosted runner without room

# Prints the best candidate as JSON, null when nothing offers all of the needs $1. $2 the
# groups in profile order, $3 the hosted runners in config order, $4 "true" or "false":
# whether hosted runners have room, $5 the rank of one that does.
choice_best() {
  jq -nc --argjson needs "$1" --argjson groups "$2" --argjson hosted "$3" --argjson room "$4" --argjson hosted_rank "$5" '
    {free: 1, busy: 3, off: 4, refused: 5} as $ranks
    | [ ($groups[] | select(.served)
          | . + {kind: "group", rank: $ranks[.state], price: 0, pull: (if .state == "free" then 0 else .weight end)}),
        ($hosted[] | . + {kind: "hosted", rank: (if $room then $hosted_rank else 6 end), pull: 0}) ]
    | to_entries
    | map(select($needs - .value.offers == []))
    | min_by([.value.rank, .value.price, (.value.offers - $needs | length), -.value.pull, .key])
    | .value'
}

# Prints one log line for each group in $2 but the chosen one, given the needs $1.
choice_log() {
  jq -nr --argjson needs "$1" --argjson groups "$2" --argjson chosen "$3" '
    $groups[]
    | select(.target != $chosen.target or .group != $chosen.group)
    | ($needs - .offers) as $missing
    | "  \(.name): " + (
        if $missing != [] then "skipped, it does not offer \($missing | join(", "))"
        elif .served | not then "skipped, it has no scale set for this repository or its owner"
        elif .state == "free" then "has room, but another one is a better match"
        else "skipped, \(.why)" end)'
}

# Prints why nothing can take a job with the needs $1. $2 the groups, $3 the hosted runners.
choice_missing() {
  jq -nr --argjson needs "$1" --argjson groups "$2" --argjson hosted "$3" '
    def list: map("\"\(.)\"") | join(", ");
    ($groups + ($hosted | map(. + {served: true}))) as $all
    | ($needs - [$all[].offers[]]) as $nowhere
    | ($needs - [$all[] | select(.served) | .offers[]]) as $not_here
    | (if $nowhere != [] then "nothing offers \($nowhere | list)"
       elif $not_here != [] then "\($not_here | list) is offered, but not to this repository or its owner"
       else "nothing offers \($needs | list) together" end)
    + "; offered: " + ([$all[] | "\(.name) (\(.offers | join(" ")))"] | if . == [] then "nothing" else join(", ") end)
    + ([$groups[] | select(.assumed and .why != "" and .state == "off") | .name]
       | if . == [] then "" else "; the offers of \(join(", ")) could not be read" end)'
}
