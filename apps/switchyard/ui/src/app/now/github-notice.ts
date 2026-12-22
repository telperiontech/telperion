import { ChangeDetectionStrategy, Component, computed, CUSTOM_ELEMENTS_SCHEMA, input } from '@angular/core';
import '@telperion/elements/date';
import '@telperion/elements/icon';

import { GitHubSource } from '../core/api';

/** Which accounts or repos cannot be read, and how old their jobs on the page are. Nothing while all is well. */
@Component({
  selector: 'app-github-notice',
  templateUrl: './github-notice.html',
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GitHubNotice {
  readonly sources = input.required<GitHubSource[]>();

  protected readonly silent = computed(() => this.sources().filter(source => source.problem));
  protected readonly failing = computed(() => this.sources().flatMap(source => source.failing));
}
