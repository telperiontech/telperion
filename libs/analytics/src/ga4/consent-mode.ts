import type { AnalyticsPurposes } from '@telperion/analytics/core/purposes';

/**
 * The Consent Mode v2 state of granted purposes: `analytics` → `analytics_storage`; `ads` → `ad_storage`,
 * `ad_user_data`, `ad_personalization`; `functional` → `functionality_storage`, `personalization_storage`;
 * `security_storage` is always granted. Missing purposes are denied.
 *
 * @param granted The purposes granted now
 * @returns The `consent` command's parameters
 */
export function ga4ConsentMode(granted: AnalyticsPurposes): Record<string, 'granted' | 'denied'> {
  const state = (on: boolean | undefined) => (on === true ? 'granted' : 'denied');

  return {
    analytics_storage: state(granted.analytics),
    ad_storage: state(granted.ads),
    ad_user_data: state(granted.ads),
    ad_personalization: state(granted.ads),
    functionality_storage: state(granted.functional),
    personalization_storage: state(granted.functional),
    security_storage: 'granted',
  };
}
