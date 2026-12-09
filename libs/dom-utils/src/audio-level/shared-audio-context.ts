/**
 * One `AudioContext` for every {@link audioLevel} measurement, open only while one runs.
 *
 * Browsers limit how many contexts a page may open, and each one keeps an audio thread busy, so
 * measurements share one: the first user opens (and resumes) it, the last one closes it.
 *
 * @internal Used by `audioLevel`; not part of the public API
 */
export class SharedAudioContext {
  static #context: AudioContext | null = null;
  static #users = 0;

  /**
   * Takes the shared context, opening it for the first user
   *
   * @returns The context, and the function that gives it back; call it once, after disconnecting the nodes
   */
  static take(): { context: AudioContext; release: () => void } {
    const context = (SharedAudioContext.#context ??= SharedAudioContext.#open());

    SharedAudioContext.#users += 1;

    return { context, release: () => SharedAudioContext.#release(context) };
  }

  static #open(): AudioContext {
    const context = new AudioContext();

    // Suspended until the page had a user gesture; resumes once it may
    context.resume().catch(() => undefined);

    return context;
  }

  static #release(context: AudioContext): void {
    SharedAudioContext.#users -= 1;

    if (SharedAudioContext.#users === 0) {
      SharedAudioContext.#context = null;
      context.close().catch(() => undefined);
    }
  }
}
