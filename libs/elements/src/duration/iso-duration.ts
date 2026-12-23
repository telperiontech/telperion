const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** Joins the parts that are not zero, each followed by its designator (`3` `M`). */
function designate(parts: [amount: number, designator: string][]): string {
  return parts
    .filter(([amount]) => amount > 0)
    .map(([amount, designator]) => `${amount}${designator}`)
    .join("");
}

/**
 * Writes a length of time as an ISO 8601 duration that `<time datetime>`
 * accepts (`PT3M20S`, `P25DT15H`, `PT1.5S`), to the millisecond. HTML allows
 * days as the largest unit and no sign, so `ms` must not be negative.
 */
export function isoDuration(ms: number): string {
  const length = Math.round(ms);
  const date = designate([[Math.floor(length / DAY), "D"]]);
  const time = designate([
    [Math.floor((length % DAY) / HOUR), "H"],
    [Math.floor((length % HOUR) / MINUTE), "M"],
    [(length % MINUTE) / SECOND, "S"],
  ]);

  return `P${date}${time && `T${time}`}`.replace(/^P$/, "PT0S");
}
