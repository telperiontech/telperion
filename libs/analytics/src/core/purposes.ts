/**
 * What a provider may need consent for:
 *
 * - `analytics`: measuring visits and use (Consent Mode `analytics_storage`);
 * - `ads`: advertising, its measurement and personalization (`ad_storage`, `ad_user_data`, `ad_personalization`);
 * - `functional`: remembering choices and personalizing the app (`functionality_storage`, `personalization_storage`).
 */
export type AnalyticsPurpose = 'analytics' | 'ads' | 'functional';

/**
 * Which purposes the person granted right now. A purpose that is missing, or not `true`, is denied.
 *
 * The app derives it from its own consent state, however it asks (a banner, a settings page, a sign-up step):
 * analytics only reads it.
 */
export type AnalyticsPurposes = { readonly [P in AnalyticsPurpose]?: boolean };
