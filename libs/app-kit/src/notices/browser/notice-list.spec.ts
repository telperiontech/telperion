// @vitest-environment jsdom
import { firstValueFrom } from 'rxjs';

import { createNotices, messages, type NoticesOptions } from '..';
import type { Message, MessageInput } from '..';
import { noticeList, type NoticeListOptions } from '.';

describe('noticeList', () => {
  const setup = (model: Partial<NoticesOptions<MessageInput, Message>> = {}, options?: NoticeListOptions) => {
    const notices = createNotices({ ...messages, limit: 9, ...model });
    const field = document.body.appendChild(document.createElement('input'));
    const list = document.body.appendChild(document.createElement('ol'));
    const running = noticeList(notices, list, options).subscribe();

    // Drawn after the list was told, with the rows that stay left in their place, as a framework does
    notices.list$.subscribe(entries => {
      const rowOf = (id: number) => list.querySelector(`[data-notice="${id}"]`);

      [...list.children].filter(row => !entries.some(({ id }) => rowOf(id) === row)).forEach(row => row.remove());
      entries.filter(({ id }) => !rowOf(id)).forEach(({ id, content }) => {
        const row = list.appendChild(document.createElement('li'));

        row.dataset['notice'] = String(id);
        row.innerHTML = `<p>${content.text}</p><button>Close</button>`;
      });
    });

    return { notices, list, field, running, button: (at: number) => list.querySelectorAll('button')[at] };
  };
  const texts = async ({ list$ }: { list$: ReturnType<typeof setup>['notices']['list$'] }) => (await firstValueFrom(list$)).map(({ content }) => content.text);
  const held = async ({ list$ }: { list$: ReturnType<typeof setup>['notices']['list$'] }) => (await firstValueFrom(list$)).every(({ time }) => time.endsAt === null);
  const press = (target: EventTarget, key: string) => target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
  const spoken = (live: string) => [...document.querySelectorAll(`[aria-live=${live}] p`)].map(line => line.textContent);

  afterEach(() => {
    vi.restoreAllMocks();
    document.body.replaceChildren();
  });

  it('holds while the pointer is over the list', async () => {
    const { notices, list } = setup();

    notices.show('Saved');
    list.dispatchEvent(new Event('pointerenter'));
    expect(await held(notices)).toBe(true);
    list.dispatchEvent(new Event('pointerleave'));
    expect(await held(notices)).toBe(false);
  });

  it('lets go when the pointer is somewhere else, also when it never left a row that was removed', async () => {
    const { notices, list, field } = setup();

    notices.show('Saved');
    list.dispatchEvent(new Event('pointerenter'));
    field.dispatchEvent(new Event('pointerover', { bubbles: true, composed: true }));
    expect(await held(notices)).toBe(false);
  });

  it('holds while the page is hidden', async () => {
    const { notices } = setup();
    const show = (state: DocumentVisibilityState) => {
      vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state);
      document.dispatchEvent(new Event('visibilitychange'));
    };

    notices.show('Saved');
    show('hidden');
    expect(await held(notices)).toBe(true);
    show('visible');
    expect(await held(notices)).toBe(false);
  });

  it('closes the notice the focus is in with Escape, and nothing with it elsewhere', async () => {
    const { notices, list, button } = setup();

    ['a', 'b'].forEach(notices.show);
    expect(press(list, 'Escape')).toBe(true);
    expect(await texts(notices)).toEqual(['a', 'b']);
    expect(press(button(1), 'Escape')).toBe(false);
    expect(await texts(notices)).toEqual(['a']);
  });

  it('gives the focus to the next notice, then the one before, and after the last back', () => {
    const { notices, field, button, list } = setup();
    // The heir gets the focus before the list is drawn again, so it is told by its text
    const heirs: (string | undefined)[] = [];

    list.addEventListener('focusin', ({ target }) => heirs.push((target as Element).closest('li')?.querySelector('p')?.textContent ?? undefined));
    ['a', 'b', 'c'].forEach(notices.show);
    field.focus();
    button(1).focus();
    press(button(1), 'Escape');
    expect(heirs).toEqual(['b', 'c']);
    button(1).focus();
    press(button(1), 'Escape');
    expect(heirs.at(-1)).toBe('a');
    button(0).focus();
    press(button(0), 'Escape');
    expect(document.activeElement).toBe(field);
  });

  it('leaves the focus alone when a notice comes, or one without it goes', async () => {
    const { notices, field } = setup();

    field.focus();
    notices.show('a');
    notices.dismiss((await firstValueFrom(notices.list$))[0].id);
    expect(document.activeElement).toBe(field);
  });

  it('comes to the list with the focus key, when there is something in it', () => {
    const { notices, list, field } = setup({}, { focusKey: 'F8' });

    field.focus();
    press(field, 'F8');
    expect(document.activeElement).toBe(field);
    notices.show('a');
    press(field, 'F8');
    expect(document.activeElement).toBe(list);
  });

  it('reads what the model says, an error at once, and takes the text away again', async () => {
    const { notices, list } = setup();

    notices.show('Saved');
    notices.show({ kind: 'error', text: 'Declined' });
    expect(list.hasAttribute('aria-live')).toBe(false);
    expect([spoken('polite'), spoken('assertive')]).toEqual([['Saved'], ['Declined']]);
    await vi.waitUntil(() => !spoken('polite').length && !spoken('assertive').length, { timeout: 2000 });
  });

  it('lets the list itself be read when the model says nothing', () => {
    const { list, running } = setup({ says: undefined });

    expect(list.getAttribute('aria-live')).toBe('polite');
    running.unsubscribe();
    expect(list.hasAttribute('aria-live')).toBe(false);
  });

  it('leaves nothing behind', async () => {
    const { notices, list, running } = setup();

    notices.show('Saved');
    list.dispatchEvent(new Event('pointerenter'));
    running.unsubscribe();
    expect(await held(notices)).toBe(false);
    expect(document.querySelector('[aria-live]')).toBeNull();
    expect(list.hasAttribute('tabindex')).toBe(false);
  });
});
