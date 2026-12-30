import { currentValue } from "@telperion/rx-utils/current-value";
import type { FacetSources, Session, SessionState } from "@telperion/app-kit/session";
import { useMemo, useSyncExternalStore } from "react";

/** What a server renders, and the browser's first render after it: nobody has asked for the session yet */
const UNKNOWN = { status: "unknown", error: null } as const;

/**
 * The state of a session of `@telperion/app-kit/session`, `unknown` until it is known. Its methods are on the session itself.
 *
 * On a server it is `unknown` and the session's source is not read.
 *
 * @example
 * ```tsx
 * const account = useSession(session);
 *
 * if (account.status === "unknown") return <Splash error={account.error} onRetry={session.retry} />;
 *
 * return account.status === "active" ? <Home user={account.data.user} /> : <SignIn ended={account.ended} />;
 * ```
 *
 * @param session - A session that stays the same between renders
 */
export function useSession<Data, Facets extends FacetSources<never>>(session: Pick<Session<Data, Facets>, "state$">): SessionState<Data, Facets> {
  const [subscribe, read] = useMemo(() => [
    (onChange: () => void) => {
      const subscription = session.state$.subscribe(onChange);

      return () => subscription.unsubscribe();
    },
    // The state is the same object until something changes
    (): SessionState<Data, Facets> => currentValue(session.state$, UNKNOWN),
  ] as const, [session]);

  return useSyncExternalStore(subscribe, read, () => UNKNOWN);
}
