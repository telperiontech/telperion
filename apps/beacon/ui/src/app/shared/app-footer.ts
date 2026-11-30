import { ChangeDetectionStrategy, Component, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import '@telperion/elements/icon';

/** The page footer: Beacon is a Telperion project, with links to Telperion and to supporting it. */
@Component({
  selector: 'bcn-app-footer',
  template: `
    <footer
      class="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-neutral-200 px-6 py-4 text-sm text-neutral-500 dark:border-neutral-800"
    >
      <p>
        Beacon is open source by
        <a href="https://telperion.tr/en/" target="_blank" rel="noopener" class="font-medium text-neutral-700 hover:underline dark:text-neutral-300">Telperion</a>.
      </p>
      <nav class="flex flex-wrap items-center gap-x-4 gap-y-2 sm:ml-auto" aria-label="Telperion">
        <a href="https://open-source.telperion.tr" target="_blank" rel="noopener" class="hover:underline">Telperion open source</a>
        <a href="https://github.com/telperiontech/telperion" target="_blank" rel="noopener" class="inline-flex items-center gap-1.5 hover:underline">
          <tp-icon family="brand" slug="github" aria-hidden="true" class="text-sm!"></tp-icon>
          GitHub
        </a>
        <a href="https://www.patreon.com/alisahin" target="_blank" rel="noopener" class="inline-flex items-center gap-1.5 hover:underline">
          <tp-icon family="brand" slug="patreon" aria-hidden="true" class="text-sm!"></tp-icon>
          Support on Patreon
        </a>
      </nav>
    </footer>
  `,
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppFooter {}
