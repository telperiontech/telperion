import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { FetcherSignal } from '@telperion/ng-pack/fetcher-signal';
import { DescribeErrorPipe } from '@telperion/ng-pack/utils';

/**
 * Says why a page has no data, or that what it shows is from before: a reload that fails leaves the last answer on
 * screen. Nothing while all is well.
 */
@Component({
  selector: 'bcn-load-failure',
  imports: [DescribeErrorPipe],
  template: `
    @if (of().error(); as error) {
      <p class="mb-3 text-sm text-danger" role="alert">
        {{ what() }} could not be read{{ of().stale() ? ' again and may be out of date' : '' }}: {{ error | describeError }}
      </p>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LoadFailure {
  readonly of = input.required<FetcherSignal<unknown>>();
  /** What the data is, as the start of the sentence: "The runs". */
  readonly what = input.required<string>();
}
