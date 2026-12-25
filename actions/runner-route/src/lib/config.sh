# shellcheck shell=bash
# Loading and validating the runner-route config:
# {"fallback": "...", "targets": {"<name>": {"labels": [...], "status": {"url", "backup_urls", "max_age", "accept", "free", "capacity"}}},
#  "profiles": {"<profile>": ["<target>", ...]},
#  "when_busy": "fallback" | "queue", "fallback_quota": {"included_usd": <n>, "reserve_usd": <n>},
#  "hosted": {"<name>": {"runs_on": "...", "offers": [...], "usd_per_minute": <n>}}, "report_url": "..."}
# A target may also have "groups": [{"name", "labels", "offers", "limit"}]. Versions up to
# v1.3.0 ignore hosted, report_url and groups.

# The name of something offered or needed.
# shellcheck disable=SC2016 # a jq program, not a shell string
OFFER_NAME_JQ='def offer_ok: type == "string" and test("^[a-z0-9][a-z0-9._-]*$");'

# Every problem of a parsed config, one per line; nothing when it is valid.
# shellcheck disable=SC2016 # a jq program, not a shell string
CONFIG_PROBLEMS_JQ="$OFFER_NAME_JQ"'
def url_ok: type == "string" and test("^https?://");
def labels_ok: type == "array" and length > 0 and all(.[]; type == "string" and length > 0);
def runs_on_ok: (type == "string" and length > 0) or labels_ok;
def offers_ok: type == "array" and length > 0 and all(.[]; offer_ok);
def offers_problem($at): if .offers | offers_ok then empty
  else "\($at).offers must be a non-empty array of names made of a-z, 0-9, \".\", \"_\" and \"-\"" end;
if type != "object" then "the config is not a JSON object" else
  (.fallback
    | if runs_on_ok then empty
      else "fallback must be a runner label or a non-empty array of labels" end),
  (if (.targets | type) != "object" then "targets must be an object" else
    (.targets | to_entries[] | .key as $k | .value
      | if type != "object" then "targets.\($k) must be an object" else
          (.labels | if labels_ok then empty else "targets.\($k).labels must be a non-empty array of strings" end),
          (if has("groups") | not then empty
           elif (.groups | type) != "array" or .groups == [] then "targets.\($k).groups must be a non-empty array"
           else
             (.groups | to_entries[] | "targets.\($k).groups[\(.key)]" as $at | .value
               | if type != "object" then "\($at) must be an object" else
                   (if (.name | type) == "string" and .name != "" then empty else "\($at).name must be a string" end),
                   (.labels | if labels_ok then empty else "\($at).labels must be a non-empty array of strings" end),
                   offers_problem($at),
                   (if has("limit") and ((.limit | type) != "number" or .limit < 1)
                    then "\($at).limit must be a number of jobs (1 or more)" else empty end)
                 end)
           end),
          (if has("status") | not then empty
           elif (.status | type) != "object" then "targets.\($k).status must be an object"
           else .status
             | (.url | if url_ok then empty
                       else "targets.\($k).status.url must be an http(s) URL" end),
               (if has("backup_urls") and (.backup_urls | type != "array" or (all(.[]; url_ok) | not))
                then "targets.\($k).status.backup_urls must be an array of http(s) URLs" else empty end),
               (if has("max_age") and ((.max_age | type) != "number" or .max_age <= 0)
                then "targets.\($k).status.max_age must be a positive number of seconds" else empty end),
               (("accept", "free", "capacity") as $rule
                | if has($rule) and (.[$rule] | type) != "string"
                  then "targets.\($k).status.\($rule) must be a jq expression in a string" else empty end),
               (if has("capacity") and (has("free") | not)
                then "targets.\($k).status.capacity needs status.free" else empty end)
           end)
        end)
  end),
  (if (.profiles | type) != "object" then "profiles must be an object" else
    .targets as $targets
    | (.profiles | to_entries[] | .key as $p | .value
      | if type != "array" or (all(.[]; type == "string") | not)
        then "profiles.\($p) must be an array of target names"
        else .[] | . as $n
          | select(($targets | type) == "object" and ($targets | has($n) | not))
          | "profiles.\($p) names an unknown target: \($n)"
        end)
  end),
  (if has("hosted") | not then empty
   elif (.hosted | type) != "object" then "hosted must be an object"
   else .targets as $targets
     | (.hosted | to_entries[] | "hosted.\(.key)" as $at | .key as $name | .value
       | if type != "object" then "\($at) must be an object" else
           (.runs_on | if runs_on_ok then empty else "\($at).runs_on must be a runner label or a non-empty array of labels" end),
           offers_problem($at),
           (if (.usd_per_minute | type) == "number" and .usd_per_minute >= 0 then empty
            else "\($at).usd_per_minute must be a number of USD (0 or more)" end)
         end,
         (select(($targets | type) == "object" and ($targets | has($name))) | "\($at) has the name of a target"))
   end),
  (if has("report_url") and (.report_url | url_ok | not) then "report_url must be an http(s) URL" else empty end),
  (if has("when_busy") and (.when_busy | IN("fallback", "queue") | not)
   then "when_busy must be \"fallback\" or \"queue\"" else empty end),
  (if has("fallback_quota") | not then empty
   elif (.fallback_quota | type) != "object" then "fallback_quota must be an object"
   else
     (if .when_busy != "queue" then "fallback_quota needs when_busy \"queue\"" else empty end),
     (.fallback_quota
       | (if (.included_usd | type) == "number" and .included_usd >= 0 then empty
          else "fallback_quota.included_usd must be a number of USD (0 or more)" end),
         (if has("reserve_usd") and ((.reserve_usd | type) != "number" or .reserve_usd < 0)
          then "fallback_quota.reserve_usd must be a number of USD (0 or more)" else empty end))
   end)
end
'

# Prints the config at $1 as compact JSON with the defaults filled in, in the one form the
# rest of the action reads:
#   when_busy "fallback"; fallback_quota: reserve_usd 0
#   each status: max_age 120, accept true, free .capacity - .busy, capacity .capacity; its
#     addresses, in order, as `urls`; `counts`, whether it had a free rule of its own
#   each target: `groups`; without any, one with the target's name and labels that offers linux,
#     marked `assumed`
#   `hosted` as a list; without any, the fallback, which offers linux
# Fails the action when it is missing or invalid.
config_load() {
  local path="$1" config problems name rule expr rc
  [ -n "$path" ] || die "no config: set the config input or the RUNNER_ROUTE_CONFIG env variable"
  [ -f "$path" ] || die "config file not found: $path"
  config="$(jq -c . "$path" 2>/dev/null)" || die "config is not valid JSON: $path"
  problems="$(jq -r "$CONFIG_PROBLEMS_JQ" <<<"$config")"
  [ -z "$problems" ] || die "invalid config $path: $(paste -sd ';' - <<<"$problems" | sed 's/;/; /g')"

  config="$(jq -c '{when_busy: "fallback", report_url: ""} + .
    | .hosted = ((.hosted // {fallback: {runs_on: .fallback, offers: ["linux"], usd_per_minute: 0}})
        | to_entries | map({name: .key, runner: .value.runs_on, offers: .value.offers, price: .value.usd_per_minute}))
    | .targets |= with_entries(.key as $name | .value |= (
        .groups //= [{name: $name, labels: .labels, offers: ["linux"], assumed: true}]
        | if has("status")
          then .status |= ({max_age: 120, accept: "true", free: ".capacity - .busy", capacity: ".capacity", counts: has("free")} + .
            + {urls: ([.url] + (.backup_urls // []))})
          else . end))
    | if has("fallback_quota") then .fallback_quota |= ({reserve_usd: 0} + .) else . end' <<<"$config")"

  # jq exits with 3 on a compile error, 5 on a runtime error (e.g. null input): only the
  # first means the rule is broken.
  while IFS=$'\t' read -r name rule expr; do
    rc=0
    jq -n "$expr" >/dev/null 2>&1 || rc=$?
    [ "$rc" -ne 3 ] || die "invalid config $path: targets.$name.status.$rule is not a jq expression: $expr"
  done < <(jq -r '.targets | to_entries[] | select(.value.status) | .key as $k | .value.status
    | ("accept", "free", "capacity") as $rule | select(has($rule)) | [$k, $rule, .[$rule]] | @tsv' <<<"$config")

  printf '%s\n' "$config"
}

# Prints the target names of profile $2, one per line. Fails the action on an unknown profile.
config_profile_targets() {
  local config="$1" profile="$2"
  jq -e --arg p "$profile" '.profiles | has($p)' <<<"$config" >/dev/null \
    || die "unknown profile '$profile'; the config has: $(jq -r '.profiles | keys | join(", ")' <<<"$config")"
  jq -r --arg p "$profile" '.profiles[$p][]' <<<"$config"
}
