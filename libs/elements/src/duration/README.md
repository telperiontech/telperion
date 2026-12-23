# `<tp-duration>`

An amount of time: a fixed one, the time since a moment (counting up) or the time left until one (counting down). For a moment in time ("3 minutes ago", "22 January"), use [`<tp-date>`](../date/README.md).

```html
<tp-duration value="200000"></tp-duration>                                  <!-- 3m 20s -->
<tp-duration value="200000" format="clock"></tp-duration>                   <!-- 3:20 -->
<tp-duration lang="tr" value="200000" format="long"></tp-duration>          <!-- 3 dakika 20 saniye -->
<tp-duration since="2024-01-22T14:30:00Z"></tp-duration>                    <!-- counts up -->
<tp-duration until="2099-01-01T00:00:00Z"></tp-duration>                    <!-- counts down -->
<tp-duration since="2024-01-22T10:00Z" until="2024-01-22T11:04Z"></tp-duration> <!-- 1h 4m -->
```

## Setup

```ts
import "@telperion/elements/duration";
```

It is also part of the root `@telperion/elements` import and of the all-in-one IIFE. Standalone script:

```html
<script src="https://unpkg.com/@telperion/elements/iife/duration/index.js"></script>
```

## Attributes / properties

| Attribute | Property | Type                           | Default   | Description |
| --------- | -------- | ------------------------------ | --------- | ----------- |
| `value`   | `value`  | `number`                       | &mdash;   | The duration in milliseconds. Wins over `since` and `until`. |
| `since`   | `since`  | `Date \| number \| string`     | &mdash;   | Start of the duration. Alone, the duration counts up. |
| `until`   | `until`  | `Date \| number \| string`     | &mdash;   | End of the duration. Alone, the duration counts down. |
| `format`  | `format` | `"short" \| "long" \| "clock"` | `"short"` | See [Format](#format). |
| `units`   | `units`  | `1 \| 2 \| 3 \| 4`             | `2`       | How many units to show at most, counted from the largest one that is not zero. Not used by `clock`. |
| `locale`  | `locale` | `string`                       | `""`      | BCP 47 tag. Defaults to the nearest `lang` attribute (also across shadow roots), then the browser. |

`since` and `until` read strings the way `<tp-date>` reads its text: ISO 8601, epoch milliseconds, or a numeric date in the locale's order. As properties they also take a `Date`, epoch milliseconds and `null` or `undefined` for none, so a job's times bind directly: the duration is live until there is an end.

```html
<!-- Angular -->
<tp-duration [since]="job.startedAt" [until]="job.finishedAt"></tp-duration>
```

**Nothing to show:** without any input, or with one that cannot be read, the element shows its own content. It is also what users see before the element upgrades (or without JavaScript):

```html
<tp-duration>–</tp-duration>
```

A duration is never negative: a negative `value`, a `since` in the future and an `until` before `since` show zero.

## Format

| `format` | 200 000 ms                         | 3 845 000 ms            | 90 000 000 ms    |
| -------- | ---------------------------------- | ----------------------- | ---------------- |
| `short`  | `3m 20s`                           | `1h 4m`                 | `1d 1h`          |
| `long`   | `3 minutes, 20 seconds`            | `1 hour, 4 minutes`     | `1 day, 1 hour`  |
| `clock`  | `3:20`                             | `1:04:05`               | `25:00:00`       |

- The units are days, hours, minutes and seconds. Zero units are left out: one hour and 5 seconds is `1h`, or `1h 5s` with `units="3"`.
- `short` and `clock` read the same in every locale; `long` uses the locale's words and digits.
- A fixed duration is rounded to the nearest value of the smallest unit shown and carries over (59.6 seconds is `1m`). Counting up rounds down, to the time that has fully passed; counting down rounds up, so zero shows only when the time is over.

The same formatting is available without the element as [`formatDuration`](../../../js-utils/README.md) from `@telperion/js-utils/time`.

## Live updates

A duration with only `since` or only `until` updates every second, on the clock it shares with `<tp-date>`. The clock pauses while the tab is hidden and catches up the moment it is visible again.

A countdown stops at zero and fires `tp-duration-end` at the moment it ends, not at the next tick, and also in a hidden tab (where browsers may delay timers by up to a minute).

```html
<button id="resend" disabled>Resend the code</button>
<tp-duration id="wait" until="2099-01-01T00:00:00Z" format="clock"></tp-duration>

<script>
  document.querySelector("#wait").addEventListener("tp-duration-end", () => {
    document.querySelector("#resend").disabled = false;
  });
</script>
```

## Events

| Event             | `detail` | When |
| ----------------- | -------- | ---- |
| `tp-duration-end` | &mdash;  | A countdown reached zero, or was already over when first rendered. Once per `until`; a new `until` starts again. |

## Accessibility

- The output is a `<time>` with an ISO 8601 `datetime` (`PT3M20S`).
- A fixed duration has a `title` with all its units in words ("1 hour, 4 minutes, 5 seconds").
- A live duration has `role="timer"` and `aria-live="off"`, named in words: screen readers read it when the user reaches it and do not announce every second, not even inside a live region. When the end matters to the user, say it yourself on `tp-duration-end`, e.g. with [`<tp-announcer>`](../announcer/README.md).

## Styling

| Part / variable         | Description |
| ----------------------- | ----------- |
| `::part(time)`          | The rendered `<time datetime="…">`. |
| `--tp-duration-numeric` | `font-variant-numeric` of the output. Defaults to `tabular-nums`, so live durations don't jitter. |
