import { type ApplicationConfig, mergeApplicationConfig, reflectComponentType, type Type } from '@angular/core';
import { createApplication } from '@angular/platform-browser';
import type { MfeBootstrap, MfeProps } from '@telperion/mfe';
import { provideBasePathRouting } from '@telperion/ng-pack/router';

/**
 * What the shell hands to an Angular remote, and the element it runs in
 *
 * @template C The shell's services
 */
export interface NgMfeProps<C = unknown> extends MfeProps<C> {
  /** The element the remote runs in, e.g. to dispatch events that the shell listens to */
  readonly host: HTMLElement;
}

/**
 * Makes an Angular app a remote: returns the `bootstrap` function a shell calls to start it (with `mountMfe` of
 * `@telperion/mfe`, or `<tng-mfe-outlet>`).
 *
 * It is `bootstrapApplication(root, config)` with the config built from what the shell passes:
 *
 * ```ts
 * import { createNgMfe } from '@telperion/ng-pack/mfe';
 *
 * export const bootstrap = createNgMfe<ShellContext>(Calendar, ({ context }) => ({
 *   providers: [provideRouter(routes), { provide: SHELL, useValue: context }],
 * }));
 * ```
 *
 * - Every call is an application of its own, in an element of its own; unmounting destroys both. When the root
 *   component fails to start, the application is destroyed too.
 * - The router stays below the shell's `basePath` (`provideBasePathRouting`). Nothing else is provided.
 * - Leave `provideBrowserGlobalErrorListeners()` to the shell: it listens to the whole page, so every remote that
 *   provides it reports the same error once more.
 *
 * @param root The root component. It is created as an element of its selector's tag
 * @param config The application's config, from the shell's props
 */
export function createNgMfe<C = unknown>(
  root: Type<unknown>,
  config: (props: NgMfeProps<C>) => ApplicationConfig = () => ({ providers: [] }),
): MfeBootstrap<C> {
  return async (host, { basePath, context }) => {
    const app = await createApplication(
      mergeApplicationConfig({ providers: [provideBasePathRouting(basePath)] }, config({ basePath, context, host })),
    );
    const element = host.ownerDocument.createElement(tagOf(root));
    const unmount = () => {
      app.destroy();
      element.remove();
    };

    host.append(element);

    try {
      app.bootstrap(root, element);
    } catch (error) {
      unmount();

      throw error;
    }

    return unmount;
  };
}

/** The tag of the component's selector; a `div` without one, as Angular does for components it creates */
function tagOf(component: Type<unknown>): string {
  return /^[a-z][\w-]*/i.exec(reflectComponentType(component)?.selector ?? '')?.[0] ?? 'div';
}
