## The shell writes, everybody follows

A page has one address bar and one history. When a shell and a remote each write to it with a router of their own, Back leaves one of them behind. So only the shell writes: `mountMfe` takes a `navigation`, and hands it to the remote.

| `navigation` | |
| --- | --- |
| `url$` | The address the page shows (`/calendar/5?view=week#today`), the current one at once and then every other one |
| `navigate(url, { replace })` | Goes to an address of the site, the remote's own or not. It answers whether the shell went there |

A remote gets the addresses below its `basePath` only, and `url$` ends when it is unmounted. From then on its `navigate()` answers `false`, so a request that comes back late moves nobody.

## In the shell

A shell without a router, or with one that follows `popstate`, uses the browser's history as it is:

```ts
import { browserNavigation, mountMfe } from '@telperion/mfe';

mountMfe({ navigation: browserNavigation(), /* … */ });
```

A shell whose router has guards writes the two members over that router, so that `navigate()` can answer `false`. For Angular's router [`<tng-mfe-outlet>`](./angular) does it.

Navigating to the address the page is at already should add nothing to the history: a router repeats the address it was given when it starts.

## In a remote with a router

The router reads its address from `url$`, and sends each change to `navigate()`. Angular remotes made with [`createNgMfe`](./angular) do so by themselves. With React Router, the plain `<Router>` takes both:

```tsx
import type { MfeProps } from '@telperion/mfe';
import { useObservable } from '@telperion/react-utils/hooks/observable.hook';
import { createPath, type Navigator, Router, type To } from 'react-router';

export function ShellRouter({ basePath, navigation, children }: Pick<MfeProps, 'basePath' | 'navigation'> & { children: ReactNode }) {
  const url = useObservable(navigation.url$, basePath);
  const navigator = useMemo((): Navigator => {
    const href = (to: To) => (typeof to === 'string' ? to : createPath(to));

    return {
      createHref: href,
      go: delta => history.go(delta),
      push: to => void navigation.navigate(href(to)),
      replace: to => void navigation.navigate(href(to), { replace: true }),
    };
  }, [navigation]);

  return (
    <Router basename={basePath} location={url} navigator={navigator}>
      {children}
    </Router>
  );
}
```

A remote without a router needs nothing but `url$`.

## Links

A plain `<a href="/reports/7">` in a remote goes through the shell without a line of code: `mountMfe` takes its click and calls `navigate()`. It works for the shell's pages and for those of any other remote.

Left to the browser are links to another origin, with a `target` or `download`, clicks that open a tab, and clicks the remote has handled itself. `target="_self"` asks for a full page load.

Files of the same origin look like pages. Say which addresses are pages: `browserNavigation({ isPage: url => !url.pathname.startsWith('/files/') })`.

## Titles

`setTitle` names the page. The shell decides what the tab shows:

```ts
setTitle: title => (document.title = `${title} – Example`),
```

## A remote that is a part of a page

A remote may also be a section of somebody else's page, such as comments next to an open item. Mount it with `part: true`: its title is ignored, and it hears every address, as none is its own.

## Unsaved work

This library does not ask before a remote is left, as it does not know what is unsaved. The shell's router asks, and the remote tells it what to ask about, through the `context`. With `createDrafts()` of `@telperion/app-kit/draft`, the remote makes its group a part of the shell's:

```ts
const drafts = createDrafts({ parent: context.drafts });
```

The [Angular guide](./angular#unsaved-work) has the whole recipe, which asks once wherever the person goes.
