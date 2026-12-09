import { linkedAbortController } from '@telperion/js-utils/abort-signal/linked-abort-controller';
import { abortableGenerator } from '@telperion/js-utils/async-iterator/abortable-generator';
import { AbortableQueue } from '@telperion/js-utils/async-iterator/abortable-queue';

import { SharedAudioContext } from './shared-audio-context';

/**
 * Options of {@link audioLevel}
 */
export interface AudioLevelOptions {
  /**
   * Ends the iteration when aborted, even while it waits for the next level
   */
  signal?: AbortSignal;

  /**
   * How often the level is read, in milliseconds
   *
   * @default 100
   */
  interval?: number;

  /**
   * How many samples each reading covers (`AnalyserNode.fftSize`, a power of two from 32 to 32768);
   * 512 samples are about 11 ms at 48 kHz
   *
   * @default 512
   */
  fftSize?: number;
}

/**
 * Iterates the loudness of an audio track with `for await`: the RMS of its samples, from 0 (silence) to 1
 * (full scale), read every `interval` milliseconds with a Web Audio `AnalyserNode`.
 *
 * - Every measurement shares one `AudioContext`, opened (and resumed) by the first and closed when the last ends.
 *   Browsers start a context only after a user gesture on the page; until then the levels are 0.
 * - Only the latest level is kept while the loop body runs, so a slow loop never falls behind.
 * - Ends when the track ends. Aborting `signal`, `break` and `return()` end it at once; its nodes are
 *   disconnected, the track itself is not stopped.
 * - Measuring starts with the first `next()`; the first level follows one `interval` later.
 *
 * Chrome feeds a remote WebRTC track into Web Audio only while a media element also plays it: attach the
 * track's stream to an `<audio>` or `<video>` element (muted is enough) or the levels stay 0.
 *
 * ```ts
 * import { audioLevel } from '@telperion/dom-utils/media/audio';
 *
 * for await (const level of audioLevel(microphone, { signal })) {
 *   meter.value = level;
 * }
 * ```
 *
 * @param track The audio track to measure
 * @param options The signal that ends the iteration, how often to read the level, and how many samples a reading covers
 * @returns An async generator of levels between 0 and 1
 */
export function audioLevel(track: MediaStreamTrack, { signal, interval = 100, fftSize = 512 }: AudioLevelOptions = {}): AsyncGenerator<number, void, undefined> {
  return abortableGenerator(signal, async function* (ended) {
    // Ends with the iteration, or when the track ends
    const measuring = linkedAbortController(ended);
    const queue = new AbortableQueue<number>({ signal: measuring.signal, latestOnly: true });
    const { context, release } = SharedAudioContext.take();
    const source = context.createMediaStreamSource(new MediaStream([track]));
    const analyser = new AnalyserNode(context, { fftSize });
    const samples = new Float32Array(analyser.fftSize);
    const timer = setInterval(() => {
      analyser.getFloatTimeDomainData(samples);
      queue.push(rootMeanSquare(samples));
    }, interval);

    track.addEventListener('ended', () => measuring.abort(), { once: true, signal: measuring.signal });
    source.connect(analyser);

    try {
      yield* queue;
    } finally {
      clearInterval(timer);
      source.disconnect();
      release();
    }
  });
}

/**
 * The root mean square of samples between -1 and 1: 0 for silence, 1 for a full-scale square wave
 */
function rootMeanSquare(samples: Float32Array): number {
  return Math.sqrt(samples.reduce((sum, sample) => sum + sample * sample, 0) / Math.max(1, samples.length));
}
