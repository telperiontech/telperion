import { EnvironmentProviders, provideAppInitializer } from '@angular/core';
import { IconSets } from '@telperion/elements/icon';

/**
 * The app's few icons as the `yard` set (`<tp-icon family="yard" slug="plug">`), bundled: the
 * Material Symbols font would be 4 MB in the binary and in the first page load.
 */
export class Icons {
  private static readonly PATHS: Readonly<Record<string, string>> = {
    online: '<circle cx="12" cy="12" r="9"/><path d="m8 12.5 2.8 2.8L16 9.5"/>',
    offline: '<circle cx="12" cy="12" r="9"/><path d="m9 9 6 6m0-6-6 6"/>',
    waiting: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    ac: '<path d="M9 3v5m6-5v5M6 8h12v3a6 6 0 0 1-12 0zm6 9v4"/>',
    battery: '<rect x="3" y="7" width="15" height="10" rx="2"/><path d="M21 11v2M7 10.5v3"/>',
    unknown: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.6 2.2c-.8.4-1.1.9-1.1 1.8m0 3v.01"/>',
    success: '<circle cx="12" cy="12" r="9"/><path d="m8 12.5 2.8 2.8L16 9.5"/>',
    failure: '<circle cx="12" cy="12" r="9"/><path d="m9 9 6 6m0-6-6 6"/>',
    stopped: '<circle cx="12" cy="12" r="9"/><path d="M8.5 12h7"/>',
    warning: '<path d="M12 4 2.8 20h18.4zm0 6v4.5m0 2.8v.01"/>',
  };

  static provide(): EnvironmentProviders {
    return provideAppInitializer(() => IconSets.register('yard', { resolve: Icons.svg }));
  }

  private static readonly svg = (slug: string): string =>
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
    `stroke-linecap="round" stroke-linejoin="round">${Icons.PATHS[slug]}</svg>`;
}
