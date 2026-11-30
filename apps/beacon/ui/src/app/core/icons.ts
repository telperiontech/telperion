import { EnvironmentProviders, provideAppInitializer } from '@angular/core';
import { IconSets, MaterialSymbols } from '@telperion/elements/icon';
import { siDocker, siGithub, siGithubactions, siNpm, siPatreon } from 'simple-icons';

/**
 * Beacon's icons, all served from Beacon itself (its CSP allows nothing else):
 * the Material Symbols font is copied from the `material-symbols` package into
 * `fonts/` at build time, and brand logos are bundled from `simple-icons` as
 * the `brand` icon set (`<tp-icon family="brand" slug="github">`).
 */
export class Icons {
  private static readonly BRANDS: Readonly<Record<string, string>> = {
    github: siGithub.svg,
    githubactions: siGithubactions.svg,
    npm: siNpm.svg,
    docker: siDocker.svg,
    patreon: siPatreon.svg,
  };

  static provide(): EnvironmentProviders {
    return provideAppInitializer(() => {
      // The package names the round variant's file "rounded".
      MaterialSymbols.setSource({ font: variant => `fonts/material-symbols-${variant === 'round' ? 'rounded' : variant}.woff2` });

      if (!IconSets.has('brand')) {
        IconSets.register('brand', { resolve: slug => Icons.BRANDS[slug] ?? Promise.reject(new Error(`no brand icon "${slug}"`)) });
      }
    });
  }
}
