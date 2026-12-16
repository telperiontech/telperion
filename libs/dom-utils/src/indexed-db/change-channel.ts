import { abortableGenerator } from '@telperion/js-utils/async-iterator/abortable-generator';
import { AbortableQueue } from '@telperion/js-utils/async-iterator/abortable-queue';

import { IndexedDbChange, IndexedDbChangesOptions } from './change';

/** What an instance posts once a transaction committed */
interface IdbChangeMessage {
  /** The instance that made the changes */
  source: string;
  changes: IndexedDbChange[];
}

/**
 * Announces the committed changes of one instance to every instance of the same database in the
 * origin (this tab, other tabs, frames and workers), over a `BroadcastChannel` named after the database.
 *
 * @internal
 */
export class IdbChangeChannel {
  static readonly #PREFIX = '@telperion/dom-utils/indexed-db/';

  /** Tells this instance's messages from the others' */
  readonly #id = crypto.getRandomValues(new Uint32Array(4)).join('-');
  readonly #name: string;

  /**
   * @param database The database's name
   */
  constructor(database: string) {
    this.#name = `${IdbChangeChannel.#PREFIX}${database}`;
  }

  /**
   * Tells the other instances (and this instance's own listeners that asked for them) what changed
   *
   * @param changes The changes of one committed transaction
   */
  announce(changes: IndexedDbChange[]): void {
    const meaningful = changes.filter(change => !('keys' in change) || change.keys.length);

    // A channel per message: posting delivers at once, so it can be closed right away and there is nothing to keep open
    if (meaningful.length) IdbChangeChannel.#post(this.#name, { source: this.#id, changes: meaningful });
  }

  /**
   * Iterates the announced changes, one change at a time
   *
   * @param options The signal that ends it, and whether to include this instance's own changes
   */
  listen({ signal, own = false }: IndexedDbChangesOptions): AsyncGenerator<IndexedDbChange, void, undefined> {
    const id = this.#id;
    const name = this.#name;

    return abortableGenerator(signal, ended => {
      const queue = new AbortableQueue<IndexedDbChange[]>({ signal: ended });
      const channel = new BroadcastChannel(name);
      const wanted = ({ source }: IdbChangeMessage) => own || source !== id;

      channel.addEventListener('message', ({ data }: MessageEvent<IdbChangeMessage>) => wanted(data) && queue.push(data.changes), { signal: ended });
      IdbChangeChannel.#onAbort(ended, () => channel.close());

      return IdbChangeChannel.#each(queue);
    });
  }

  /** Runs `task` once `signal` aborts, or now when it already has: a listener added to an aborted signal never runs */
  static #onAbort(signal: AbortSignal, task: () => void): void {
    if (signal.aborted) task();
    else signal.addEventListener('abort', task, { once: true });
  }

  static #post(name: string, message: IdbChangeMessage): void {
    const channel = new BroadcastChannel(name);

    channel.postMessage(message);
    channel.close();
  }

  static async *#each(lists: AsyncIterable<IndexedDbChange[]>): AsyncGenerator<IndexedDbChange, void, undefined> {
    for await (const changes of lists) yield* changes;
  }
}
