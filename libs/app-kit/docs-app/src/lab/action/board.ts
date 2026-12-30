import type { ActionStrategy } from '@telperion/app-kit/action';
import { Tracks, type Track } from './track';

/** What happens to the calls: a press calls every action, a run starts, a call is over */
export type BoardEvent =
	| { readonly type: 'press'; readonly id: number; readonly at: number }
	| { readonly type: 'start'; readonly strategy: ActionStrategy; readonly id: number; readonly at: number }
	| { readonly type: 'end'; readonly strategy: ActionStrategy; readonly id: number; readonly at: number; readonly answeredBy: number | null };

/** The calls of every action since the last time all of them were idle */
export type Board = readonly Track[];

export class Boards {
	static readonly empty: Board = [];

	/** Folds one event into the board; a press while nothing is open begins a new one */
	static reducer(strategies: readonly ActionStrategy[]) {
		return (board: Board, event: BoardEvent): Board => {
			switch (event.type) {
				case 'press':
					return [
						...(board.some(Tracks.isOpen) ? board : Boards.empty),
						...strategies.map((strategy) => ({ strategy, id: event.id, calledAt: event.at })),
					];
				case 'start':
					return Boards.#change(board, event, { startedAt: event.at });
				case 'end':
					return Boards.#change(board, event, { endedAt: event.at, answeredBy: event.answeredBy });
			}
		};
	}

	/** How many times the button was pressed */
	static presses(board: Board): number {
		return new Set(board.map(({ id }) => id)).size;
	}

	static #change(board: Board, { strategy, id }: Pick<Track, 'strategy' | 'id'>, change: Partial<Track>): Board {
		return board.map((track) => (track.strategy === strategy && track.id === id ? { ...track, ...change } : track));
	}
}
