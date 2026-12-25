# shellcheck shell=bash
# The groups of one target, from whatever says so, in one shape, so that the choice
# (choice.sh) runs one path. A group is a set of runners with one image and one label:
#   {target, group, name, runner, offers, serves, state, weight, words, why}
# `name` is for messages, `serves` null (everyone) or a list of owners and repositories,
# `weight` how many jobs it runs at most, `why` why it has no room.
#
# state: "free"     up, and has room
#        "busy"     up, without room
#        "off"      no fresh status, or its autoscaler does not work, or no runner is online:
#                   a job waits until it is back
#        "refused"  up, but the `accept` rule says it should take no jobs now
#
# Room comes from the status when it has a `free` rule (autoscaled runners: the runner list
# shows nothing idle) or groups, else from the runner list.

# Prints the groups of target $2 (its config object, defaults filled in), named $1, as a JSON
# array. $3 is the runner list file, $4 the scope (owner.sh), $5 a path prefix for its files.
target_groups() {
  local name="$1" target="$2" runners="$3" scope="$4" out="$5"
  local status reason="" accepted=true free=null capacity=null accept free_rule capacity_rule

  status="$(jq -c '.status // empty' <<<"$target")"
  if [ -n "$status" ]; then
    if reason="$(status_collect "$status" "$out" "$name")"; then
      accept="$(jq -r .accept <<<"$status")"
      free_rule="$(jq -r .free <<<"$status")"
      capacity_rule="$(jq -r .capacity <<<"$status")"
      jq -e "($accept) == true" "$out.json" >/dev/null 2>&1 || accepted=false
      free="$(status_number "$free_rule" "$out.json")"
      capacity="$(status_number "$capacity_rule" "$out.json")"
    fi
  fi
  [ -f "$out.groups.json" ] || printf '{"fresh": false}\n' >"$out.groups.json"

  jq -nc --arg name "$name" --arg reason "$reason" --argjson target "$target" --argjson scope "$scope" \
    --argjson accepted "$accepted" --argjson free "$free" --argjson capacity "$capacity" \
    --slurpfile told "$out.groups.json" --slurpfile runners "$runners" "$GROUPS_JQ"
}

# Prints the number, rounded down, that rule $1 gives on the status in file $2; null when none.
status_number() {
  jq -c "[($1) | numbers | floor][0]" "$2" 2>/dev/null || printf 'null\n'
}

# shellcheck disable=SC2016 # a jq program, not a shell string
GROUPS_JQ='
def lower: map(ascii_downcase);
# What the runner list says of the runners with all labels $want.
def listed($want): [$runners[0][] | select((($want | lower) - ([.labels[].name] | lower)) == [])]
  | {all: length, online: map(select(.status == "online")) | length,
     idle: map(select(.status == "online" and (.busy | not))) | length};

$told[0] as $told
| ($told | has("groups")) as $reported
| ($reported or ($target.status // {} | .counts // false)) as $by_status
| (if $reported then $told.groups else $target.groups end) as $groups
| $groups[]
| . as $g
# Numbers and readiness of an old answer say nothing about now; whom a group serves does.
| (if $told.fresh then . else del(.busy) end) as $now
| (if (.serves | type) == "array" then [.serves[] | objects | select(.scope | type == "string")] else null end) as $serves
| ($serves | if . then map(select(.scope | ascii_downcase | IN($scope.scopes[]))) else null end) as $mine
| listed(.labels) as $listed
| (if ($now.busy | type) == "number" and ($g.limit | type) == "number" then $g.limit - $now.busy else null end) as $own_room
| ([$free, $own_room | numbers] | min) as $room
| {
    target: $name, group: $g.name, runner: $g.labels, offers: $g.offers,
    name: (if ($groups | length) == 1 and $g.name == $name then $name else "\($name)/\($g.name)" end),
    serves: ($serves | if . then map(.scope) else null end),
    served: ($mine == null or $mine != []), assumed: ($g.assumed // false)
  }
+ (if $by_status then
    {weight: ([$capacity, $g.limit | numbers] | min // 0)}
    | . + {words: "capacity \(.weight)"}
  else {weight: $listed.online, words: "\($listed.online) online runner(s)"} end)
# The first line that is true decides.
+ ([
    (select(($by_status | not) and $listed.all == 0)
      | {state: "off", why: "no runner has the labels \($g.labels | join(", "))"}),
    (select(($by_status | not) and $listed.online == 0)
      | {state: "off", why: "its \($listed.all) runner(s) are offline"}),
    (select($reason != "")
      | {state: "off", why: $reason}),
    (select($accepted | not)
      | {state: "refused", why: "its status does not pass the accept rule \($target.status.accept)"}),
    (select($by_status and $free == null)
      | {state: "off", why: "its status gives no number for the free rule \($target.status.free)"}),
    (select($by_status and $capacity == null)
      | {state: "off", why: "its status gives no number for the capacity rule \($target.status.capacity)"}),
    (select($by_status and $capacity <= 0)
      | {state: "off", why: "its status shows no free capacity (free \($free) of \($capacity))"}),
    (select($told.fresh and $mine != null and $mine != [] and (any($mine[]; .ready == true) | not))
      | {state: "off", why: "its autoscaler is not ready for \($mine | map(.scope) | join(", "))"}),
    (select($by_status and $free <= 0)
      | {state: "busy", why: "its status shows no free capacity (free \($free) of \($capacity))"}),
    (select($by_status and $room <= 0)
      | {state: "busy", why: "its \($g.limit) slot(s) are busy"}),
    (select(($by_status | not) and $listed.idle == 0)
      | {state: "busy", why: "its \($listed.online) online runner(s) are busy"}),
    {state: "free", why: ""}
  ][0])
'
