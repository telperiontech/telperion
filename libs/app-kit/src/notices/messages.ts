import { seconds } from '@telperion/js-utils/time/seconds';

import type { NoticeModel } from './notices.types';

/** A notice of the {@link messages} model */
export interface Message {
  readonly kind: 'success' | 'info' | 'error';
  readonly text: string;
  /** The one thing somebody can do about it, such as "Undo". What needs a choice is a dialog, not a notice. */
  readonly action?: { readonly label: string; readonly run: () => void };
}

/** What can be written for a {@link Message}: its text, or the message; without a `kind` it is a success */
export type MessageInput = string | (Omit<Message, 'kind'> & Partial<Pick<Message, 'kind'>>);

/**
 * A model that is ready for `createNotices`: a text, one of three kinds, and an action such as "Undo".
 *
 * - An error stays until it is closed, one with an action for 10 seconds, the others for 6.
 * - The same text of the same kind is shown once. Two with an action are never the same: each undoes something else.
 * - A screen reader reads the text, and an error at once.
 *
 * It has no options. Replace one of its functions (`{ ...messages, lasts: () => seconds(8) }`), or write a model of
 * your own when a notice is something else.
 */
export const messages = {
  from: (input: MessageInput): Message => ({ kind: 'success', ...(typeof input === 'string' ? { text: input } : input) }),
  lasts: ({ kind, action }) => (kind === 'error' ? Infinity : seconds(action ? 10 : 6)),
  key: ({ kind, text, action }) => (action ? null : `${kind}:${text}`),
  says: ({ kind, text }) => ({ text, urgent: kind === 'error' }),
} satisfies NoticeModel<MessageInput, Message>;
