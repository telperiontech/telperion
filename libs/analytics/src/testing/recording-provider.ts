import type { AnalyticsEventData } from '@telperion/analytics/core/events';
import type { AnalyticsCsp, AnalyticsProvider, AnalyticsSession } from '@telperion/analytics/core/provider';
import type { AnalyticsPurpose, AnalyticsPurposes } from '@telperion/analytics/core/purposes';
import type { PageView } from '@telperion/analytics/privacy/page-view';

/**
 * One call a {@link RecordingProvider} received
 */
export type RecordedCall =
  | { readonly type: 'install' }
  | { readonly type: 'forget' }
  | { readonly type: 'purposes'; readonly granted: AnalyticsPurposes }
  | { readonly type: 'pageView'; readonly view: PageView }
  | { readonly type: 'event'; readonly event: AnalyticsEventData };

/**
 * Options of {@link RecordingProvider}
 */
export interface RecordingProviderOptions {
  /** `['analytics']` by default */
  readonly requires?: readonly AnalyticsPurpose[];
  /** `{}` by default */
  readonly csp?: AnalyticsCsp;
}

/**
 * A provider that records every call it receives, in order, for tests of what an app sends and when
 */
export class RecordingProvider implements AnalyticsProvider {
  readonly requires: readonly AnalyticsPurpose[];
  readonly csp: AnalyticsCsp;
  /** Every call, in order */
  readonly calls: RecordedCall[] = [];

  constructor({ requires = ['analytics'], csp = {} }: RecordingProviderOptions = {}) {
    this.requires = requires;
    this.csp = csp;
  }

  /** The page views received, in order */
  get pageViews(): PageView[] {
    return this.calls.flatMap(call => (call.type === 'pageView' ? [call.view] : []));
  }

  /** The events received, in order */
  get events(): AnalyticsEventData[] {
    return this.calls.flatMap(call => (call.type === 'event' ? [call.event] : []));
  }

  install(): AnalyticsSession {
    this.calls.push({ type: 'install' });

    return {
      purposes: granted => this.calls.push({ type: 'purposes', granted }),
      pageView: view => this.calls.push({ type: 'pageView', view }),
      event: event => this.calls.push({ type: 'event', event }),
    };
  }

  forget(): void {
    this.calls.push({ type: 'forget' });
  }
}

/**
 * A provider that records its calls, for tests (see {@link RecordingProvider})
 *
 * @param options The purposes it requires and its CSP sources
 * @returns The provider
 */
export function recordingProvider(options?: RecordingProviderOptions): RecordingProvider {
  return new RecordingProvider(options);
}
