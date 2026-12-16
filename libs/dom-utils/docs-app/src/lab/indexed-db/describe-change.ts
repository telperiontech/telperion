import { KeyRange, type IndexedDbChange, type IndexedDbKeyBounds } from '@telperion/dom-utils/indexed-db';
import type { ChunkKey } from './chunk-db';
import { ChunkLab } from './chunk-lab';

/** A reported change in a line: the keys it names, or its range */
export class ChangeText {
	static of(change: IndexedDbChange): string {
		return 'keys' in change ? change.keys.map((key) => ChunkLab.key(key as ChunkKey)).join(', ') : ChangeText.#range(change.range);
	}

	static #range(range: IndexedDbKeyBounds): string {
		const bounds = [range.lower, range.upper].map((bound) => (bound === undefined ? '…' : JSON.stringify(bound)));

		return KeyRange.fromBounds(range) ? `range ${bounds.join(' to ')}` : 'every record (clear)';
	}
}
