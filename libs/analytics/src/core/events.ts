/**
 * The custom events an app may send, by name, with their parameters. Empty by default, so no custom event can be
 * sent until the app declares its own by augmenting the interface:
 *
 * ```ts
 * declare module '@telperion/analytics/core/events' {
 *   interface AnalyticsEvents {
 *     drop_created: { files: number };
 *     plan_chosen: { plan: 'free' | 'pro' };
 *   }
 * }
 * ```
 *
 * Names and parameters are checked at compile time; keep ids, names and free text out of the parameters.
 */
export interface AnalyticsEvents {}

/**
 * One custom event: a name of {@link AnalyticsEvents} with its parameters
 */
export type AnalyticsEvent = {
  [K in keyof AnalyticsEvents]: { readonly name: K; readonly params: AnalyticsEvents[K] };
}[keyof AnalyticsEvents];

/**
 * A custom event as providers receive it: one of {@link AnalyticsEvents}, seen without its declared types
 */
export interface AnalyticsEventData {
  readonly name: string;
  readonly params: object;
}
