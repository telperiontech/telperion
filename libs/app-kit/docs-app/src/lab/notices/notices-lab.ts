import { action, type Action } from '@telperion/app-kit/action';
import { createNotices, messages, noticesOf } from '@telperion/app-kit/notices';
import { delay, of, throwError, timer, switchMap } from 'rxjs';

const NAMES = ['Ada', 'Grace', 'Edsger', 'Barbara', 'Alan'];

/** Actions that answer after a moment, and the notices that follow them */
export class NoticesLab {
	readonly notices = createNotices(messages);

	readonly save = action(() => of(undefined).pipe(delay(300)));
	readonly remove = action((name: string) => of(name).pipe(delay(300)));
	readonly restore: Action<string, string> = action((name: string) => of(name).pipe(delay(300)));
	readonly pay = action(() => timer(300).pipe(switchMap(() => throwError(() => new Error('Card declined')))));

	readonly #names = this.#cycle();

	constructor() {
		this.notices.follow([
			noticesOf(this.save, { success: 'Saved', failure: null }),
			noticesOf(this.remove, {
				success: ({ input }) => ({ text: `${input} removed`, action: { label: 'Undo', run: () => this.restore.run(input) } }),
				failure: null,
			}),
			noticesOf(this.restore, { success: ({ input }) => ({ kind: 'info', text: `${input} is back` }), failure: null }),
			noticesOf(this.pay, { success: null, failure: ({ error }) => ({ kind: 'error', text: (error as Error).message }) }),
		]);
	}

	nextName(): string {
		return this.#names.next().value;
	}

	*#cycle(): Generator<string, never> {
		while (true) yield* NAMES;
	}
}
