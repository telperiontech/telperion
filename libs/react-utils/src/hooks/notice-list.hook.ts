import type { Notices } from "@telperion/app-kit/notices";
import { noticeList, type NoticeListOptions } from "@telperion/app-kit/notices/browser";
import { type RefCallback, useEffect, useState } from "react";

/**
 * A ref for the element that draws notices, which gives it what it does besides drawing: the time, the keyboard and
 * screen readers.
 *
 * - Time stops while the pointer is over it, the keyboard's focus is in it, or the page is hidden.
 * - A screen reader reads each new notice.
 * - Escape closes the notice the focus is in, and the focus moves on to the next one, or back where it came from.
 *
 * Give each row the id of its notice as `data-notice`, and keep the element on the page while there are no notices.
 *
 * @example
 * ```tsx
 * const list = useNotices(notices);
 * const ref = useNoticeList(notices, { focusKey: "F8" });
 *
 * return (
 *   <ol ref={ref} aria-label="Notices">
 *     {list.map(({ id, content }) => (
 *       <li key={id} data-notice={id}>
 *         {content.text}
 *         <button type="button" onClick={() => notices.dismiss(id)}>Close</button>
 *       </li>
 *     ))}
 *   </ol>
 * );
 * ```
 *
 * @param notices - The notices the element draws; the same ones between renders
 * @param options - `focusKey`: the key that moves the focus here from anywhere on the page, e.g. `F8`; none by default
 */
export function useNoticeList(
  notices: Pick<Notices<never, unknown>, "list$" | "spoken$" | "dismiss" | "holdWhile">,
  { focusKey = null }: NoticeListOptions = {},
): RefCallback<HTMLElement> {
  // State and not a ref object: the element may come later than the component, or be replaced
  const [element, setElement] = useState<HTMLElement | null>(null);

  useEffect(() => {
    if (!element) return;

    const running = noticeList(notices, element, { focusKey }).subscribe();

    return () => running.unsubscribe();
  }, [notices, element, focusKey]);

  return setElement;
}
