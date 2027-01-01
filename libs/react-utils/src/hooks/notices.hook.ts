import type { Notice, Notices } from "@telperion/app-kit/notices";
import { currentValue } from "@telperion/rx-utils/current-value";
import { useMemo, useSyncExternalStore } from "react";

/** What a server renders, and the browser's first render after it: notices are for one person, and go by themselves */
const NONE: readonly never[] = [];

/**
 * The notices of `@telperion/app-kit/notices`, oldest first: short messages that go by themselves, such as "Saved".
 * Its methods are on the notices themselves.
 *
 * Draw them once in the app, in an element with the ref of {@link useNoticeList}. A component that only shows a notice
 * needs no hook: it calls `notices.show()`.
 *
 * On a server the list is empty.
 *
 * @example
 * ```tsx
 * const notices = createNotices(messages);
 *
 * function Toasts() {
 *   const list = useNotices(notices);
 *   const ref = useNoticeList(notices);
 *
 *   return (
 *     <ol ref={ref} aria-label="Notices">
 *       {list.map(({ id, content }) => <li key={id} data-notice={id}>{content.text}</li>)}
 *     </ol>
 *   );
 * }
 * ```
 *
 * @param notices - Notices that stay the same between renders
 */
export function useNotices<Content>(notices: Pick<Notices<never, Content>, "list$">): readonly Notice<Content>[] {
  const [subscribe, read] = useMemo(() => {
    // Each subscriber of `list$` gets arrays of its own, and React needs the same one until something changes
    let list: readonly Notice<Content>[] = currentValue(notices.list$, NONE);

    return [
      (onChange: () => void) => {
        const subscription = notices.list$.subscribe(next => {
          if (sameNotices(list, next)) return;

          list = next;
          onChange();
        });

        return () => subscription.unsubscribe();
      },
      () => list,
    ] as const;
  }, [notices]);

  return useSyncExternalStore(subscribe, read, () => NONE);
}

/** A notice that changes is another object */
function sameNotices<Content>(one: readonly Notice<Content>[], other: readonly Notice<Content>[]): boolean {
  return one.length === other.length && one.every((notice, index) => notice === other[index]);
}
