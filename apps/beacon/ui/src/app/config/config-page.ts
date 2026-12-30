import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  CUSTOM_ELEMENTS_SCHEMA,
  input,
} from '@angular/core';
import {
  IsActiveMatchOptions,
  RouterLink,
  RouterLinkActive,
} from '@angular/router';
import '@telperion/elements/button';
import '@telperion/elements/icon';
import { fetcherSignal } from '@telperion/ng-pack/fetcher-signal';
import { Subject } from 'rxjs';

import '../core/code';
import { FileConfig, StoredConfig } from '../core/api';
import { LoadFailure } from '../shared/load-failure';

/** Which YAML the page shows (the `view` query parameter). */
type View = 'running' | 'file';

/**
 * The config as YAML: the one Beacon runs with (stored, as `beacon export` writes it) and the config file
 * (BEACON_CONFIG) as it is on disk, with what the next start would change when the two differ.
 */
@Component({
  selector: 'bcn-config-page',
  host: { class: 'mx-auto block max-w-5xl' },
  imports: [LoadFailure, RouterLink, RouterLinkActive],
  templateUrl: './config-page.html',
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConfigPage {
  /** A view's link is active only with its own `view` query parameter. */
  protected readonly exact: IsActiveMatchOptions = {
    paths: 'exact',
    queryParams: 'exact',
    matrixParams: 'ignored',
    fragment: 'ignored',
  };

  readonly view = input<View, string | undefined>('running', {
    transform: (v) => (v === 'file' ? 'file' : 'running'),
  });

  /** Reload button: both are read again (the file can change on disk at any time). */
  protected readonly reloads = new Subject<void>();

  protected readonly stored = fetcherSignal<StoredConfig | null>({
    url: '/api/config',
    fallback: null,
    reloadOn: this.reloads,
  });

  protected readonly file = fetcherSignal<FileConfig | null>({
    url: '/api/config/file',
    fallback: null,
    reloadOn: this.reloads,
  });

  /** BEACON_CONFIG is not set, so there is no file. */
  protected readonly noFile = computed(() => {
    const err = this.file.error();

    return err instanceof HttpErrorResponse && err.status === 404;
  });
}
