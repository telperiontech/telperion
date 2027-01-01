/** One behaviour of the package, as the overview page shows it */
export interface Behaviour {
	readonly id: string;
	readonly title: string;
	readonly text: string;
	readonly usage: string;
	/** What everybody writes around it, and what it is here */
	readonly parts: readonly { need: string; here: string }[];
	/** Its layers for a framework, by the path of their docs */
	readonly layers: readonly { framework: string; name: string; path: string }[];
}

export const BEHAVIOURS: readonly Behaviour[] = [
	{
		id: 'action',
		title: 'Action: work with one rule for overlapping starts',
		text: 'A button that must not send twice, a search where only the last text counts, a report several people ask for at once, a cleanup every minute. An action can be started from several places, has one rule for overlapping starts, and anyone can follow its state. For the browser and the server.',
		usage: `import { action } from '@telperion/app-kit/action';

const remove = action((id: string, { signal }) => api.delete(\`/members/\${id}\`, { signal }), {
  after: () => members.reload(), // awaited before the run settles
});

remove.run('42');
remove.run('42'); // ignored: the first one is still running

remove.state.subscribe(({ pending, inputs, error }) => render({ pending, inputs, error }));`,
		parts: [
			{ need: 'Is it running, and for which row?', here: 'pending and inputs' },
			{ need: 'What does a second start do?', here: 'strategy, per key with by' },
			{ need: 'Where does the error go?', here: 'error, until the next run starts' },
			{ need: 'How is it stopped?', here: 'cancel(), and an AbortSignal for the work' },
			{ need: 'When is the screen up to date again?', here: 'after, awaited before the run settles' },
			{ need: 'I need the answer of this one start', here: 'call(), a Promise' },
		],
		layers: [
			{ framework: 'Angular', name: 'actionSignal', path: '/ng-pack/guides/actions' },
			{ framework: 'React', name: 'useAction', path: '/react-utils/guides/actions' },
		],
	},
	{
		id: 'draft',
		title: 'Draft: typed text that does not get lost',
		text: 'The saved copy, the copy somebody is working on, and their difference, field by field. On top of it: whether a page, a panel or the tab may be left, and a store that brings the text back. On the web, on a phone and in a desktop app.',
		usage: `import { createDrafts, draft } from '@telperion/app-kit/draft';

const title = draft({ saved$: item$, savedBy: save }); // save is an action
const drafts = createDrafts({ ask: labels => showAlert(labels) });

drafts.add(title, { label: 'Title' });
title.edit({ title: 'New' });

drafts.leave().subscribe(leaves => leaves && goBack());`,
		parts: [
			{ need: 'Is anything unsaved, and what?', here: 'unsaved and changes, field by field' },
			{ need: 'It was saved while somebody went on typing', here: 'Only what was sent is saved' },
			{ need: 'A colleague changed the same record', here: 'Typed text stays, and the field is in conflicts' },
			{ need: 'The page is left during a save', here: 'leave() waits for it, then asks if it has to' },
			{ need: 'The browser tab closes', here: 'holdTab(): the browser asks, only while something would be lost' },
			{ need: 'The text should be there tomorrow', here: 'storedDraft(), with any store' },
		],
		layers: [
			{ framework: 'Angular', name: 'ng-pack/draft', path: '/ng-pack/guides/unsaved-changes' },
		],
	},
	{
		id: 'notices',
		title: 'Notices: short messages that go by themselves',
		text: 'Saved, Card declined, Ada removed with an Undo. The list, the time and the order, for whatever your messages are: the model is yours, or one that is ready. On the web, on a phone, in a desktop app and in a game.',
		usage: `import { createNotices, messages, noticesOf } from '@telperion/app-kit/notices';

const notices = createNotices(messages);

notices.show('Saved');
notices.follow(noticesOf(remove, { // remove is an action
  success: ({ input }) => ({ text: \`\${input.name} removed\`, action: { label: 'Undo', run: () => add.run(input) } }),
  failure: ({ error }) => ({ kind: 'error', text: describe(error) }),
}));

notices.list$.subscribe(list => render(list));`,
		parts: [
			{ need: 'Four messages at once, and one is an error', here: 'The one with the least time left goes' },
			{ need: 'The same message again', here: 'key: it is renewed in its place' },
			{ need: 'It goes while somebody reads it', here: 'holdWhile(): the pointer, the focus, a hidden page' },
			{ need: 'The page changes right after the save', here: 'The notice stays, or goes with until' },
			{ need: 'A bar or a counter for the time', here: 'time, and timeLeft()' },
			{ need: 'Keyboard and screen readers', here: 'noticeList(), for any list element' },
		],
		layers: [
			{ framework: 'Angular', name: 'noticesSignal', path: '/ng-pack/guides/notices' },
			{ framework: 'React', name: 'useNotices', path: '/react-utils/guides/notices' },
		],
	},
	{
		id: 'session',
		title: 'Session: one place that knows who is signed in',
		text: 'Whether there is a session, whose it is, why it ended, and one renewal for everybody who needs it. It can come from a cookie, a store, the main process of a desktop app or a plain function. HTTP is a layer of its own.',
		usage: `import { ReactiveWebLocalStorage } from '@telperion/reactive-storage/reactive-web-local-storage';
import { createSession, storedSession } from '@telperion/app-kit/session';

const session = createSession({
  source: storedSession<Grant>(new ReactiveWebLocalStorage('my-app'), 'session'),
  identity: grant => grant.user.id,
  renew: grant => auth.renew(grant.refreshToken), // new data, or null when the session is over
});

session.state$.subscribe(state => render(state)); // unknown, none or active

await session.start(grant); // after a sign-in
await session.end();`,
		parts: [
			{ need: 'Nobody knows yet whether there is a session', here: 'The state is unknown: show neither the app nor the sign-in page' },
			{ need: 'Ten requests fail together', here: 'One renewal, then each is sent once more' },
			{ need: 'Two tabs renew at the same time', here: 'One does, the other takes what it saved' },
			{ need: 'Somebody signs out in another tab', here: 'Every tab hears of it, and knows it was elsewhere' },
			{ need: 'The connection is lost', here: 'The session stays, with the error next to it' },
			{ need: 'Somebody signs out during a renewal', here: 'The renewal is not saved' },
		],
		layers: [
			{ framework: 'Angular', name: 'ng-pack/session', path: '/ng-pack/session' },
			{ framework: 'React', name: 'useSession', path: '/react-utils/hooks/session.hook' },
		],
	},
];
