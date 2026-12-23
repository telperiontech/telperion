/** The longest delay `setTimeout` takes; a longer one would fire at once. */
const MAX_DELAY = 2 ** 31 - 1;

/**
 * Calls `listener` when the clock reaches `at` (epoch ms), however far away
 * that is. Unlike the shared ticker it hits the moment itself, not the next
 * full second, and goes on while the document is hidden (where browsers may
 * delay timers by up to a minute). Returns the function that cancels it.
 */
export function onDeadline(at: number, listener: () => void): () => void {
  let timer: ReturnType<typeof setTimeout>;
  const arm = () => {
    timer = setTimeout(
      () => (Date.now() < at ? arm() : listener()),
      Math.min(Math.max(0, at - Date.now()), MAX_DELAY),
    );
  };

  arm();

  return () => clearTimeout(timer);
}
