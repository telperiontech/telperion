/** A duration in ms as "42 s", "3 min 5 s" or "1 h 2 min"; "0 s" for none. */
export function formatDuration(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));

  if (s < 60) return `${s} s`;

  if (s < 3600) return [`${Math.floor(s / 60)} min`, s % 60 ? `${s % 60} s` : ''].filter(Boolean).join(' ');

  return `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min`;
}
