import { PlatformLocation } from '@angular/common';
import { DOCUMENT, type EnvironmentProviders, inject, InjectionToken, makeEnvironmentProviders } from '@angular/core';
import { Title } from '@angular/platform-browser';
import type { MfeNavigation, MfeProps } from '@telperion/mfe';
import { provideBasePathRouting } from '@telperion/ng-pack/router';

import { ShellPlatformLocation } from './shell-platform-location';

/** The address bar of the shell around this app, for the outlets in it; without one, this app is the outermost shell */
export const SHELL_NAVIGATION = new InjectionToken<MfeNavigation>('SHELL_NAVIGATION');

/** Names the page through the shell, for `Title` and the `title` of routes */
class ShellTitle extends Title {
  constructor(readonly name: MfeProps['setTitle']) {
    super(inject(DOCUMENT));
  }

  override setTitle(title: string): void {
    this.name(title);
  }
}

/**
 * Binds an Angular app to the shell around it: its router to the shell's address bar, below the remote's base path, and
 * its `Title` to the shell's. `createNgMfe()` does it for a remote; provide it yourself in a test of the remote's pages:
 *
 * ```ts
 * import { fakeShell } from '@telperion/mfe/testing';
 *
 * const shell = fakeShell({ basePath: '/calendar', context: null });
 *
 * TestBed.configureTestingModule({ providers: [provideRouter(routes), provideMfe(shell.props)] });
 * ```
 *
 * @param props What the shell gave to the remote
 */
export function provideMfe({ basePath, navigation, setTitle }: Pick<MfeProps, 'basePath' | 'navigation' | 'setTitle'>): EnvironmentProviders {
  return makeEnvironmentProviders([
    provideBasePathRouting(basePath),
    { provide: PlatformLocation, useFactory: () => new ShellPlatformLocation({ basePath, navigation }) },
    { provide: Title, useFactory: () => new ShellTitle(setTitle) },
    { provide: SHELL_NAVIGATION, useValue: navigation },
  ]);
}
