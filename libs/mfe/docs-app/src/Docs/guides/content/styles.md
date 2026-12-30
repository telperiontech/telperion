## Stylesheets of a remote

A remote names its stylesheets next to `bootstrap`:

```ts
export const styles = [new URL('./remote.css', import.meta.url)];
```

`mountMfe` adds them to the page, waits until they are loaded, starts the remote, and removes them after it is unmounted. A remote is never seen without its styles, and leaves none behind. When one does not load, the mount fails with a `MfeStylesError`.

It takes a `URL` and no string, because a relative path in a remote would be one of the shell's. The files are asked for with CORS, as the module is, so the remote's server has to allow the shell's origin.

A remote whose bundler puts the CSS into the JavaScript needs no `styles`.

## Keeping them to the remote

The styles apply to the whole page while the remote is there. `@scope` keeps their rules inside the remote's own element:

```css
@scope (calendar-app) {
  h1 { font-size: 1.5rem; }
}
```

Every remote gets a box of its own but no name, so use an element the remote renders: its root component's tag, or a class.

With Tailwind v4, put the utilities into the scope, and leave the reset (`preflight`) to the shell:

```css
@layer theme, utilities;
@import 'tailwindcss/theme' layer(theme);

@layer utilities {
  @scope (calendar-app) {
    @tailwind utilities;
  }
}
```

What a remote renders outside its element, such as a dialog appended to `<body>`, is outside the scope as well. Use `<dialog>` or `popover`, which stay where they are in the document.

There is no option for a shadow root. A shell that wants one mounts into it: `host` may be in a shadow root, and the stylesheets then go there.

## The theme

Colours that come from the shell's custom properties, or from `light-dark()`, change with the page by themselves. For what CSS does not reach, such as a map or a canvas, there is `theme$`:

```ts
export const bootstrap: MfeBootstrap = (host, { theme$ }) => {
  const map = createMap(host);
  const following = theme$.subscribe(theme => map.setStyle(styles[theme]));

  return () => following.unsubscribe();
};
```

It is `light` or `dark` as the `color-scheme` around the remote says, now and on every change. So the shell sets `color-scheme` as it does for itself, and has nothing to pass on.

## The language

`language$` is the closest `lang` around the remote, now and on every change; for most pages that is `<html lang="en">`. It is empty when the page names none.
