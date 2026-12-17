import { compact } from '@telperion/js-utils/array/compact';

import type { AnalyticsProviderInput } from '@telperion/analytics/core/provider';

/**
 * The Content-Security-Policy sources of a set of providers, by directive, each source once
 */
export interface AnalyticsCspSources {
  readonly scriptSrc: string[];
  readonly connectSrc: string[];
  readonly imgSrc: string[];
}

/**
 * The Content-Security-Policy sources the providers that are on need: none when every provider is off, so a
 * policy built from it names no analytics host unless analytics is configured.
 *
 * ```ts
 * import { analyticsCsp } from '@telperion/analytics/csp';
 * import { ga4 } from '@telperion/analytics/ga4';
 *
 * const { scriptSrc, connectSrc } = analyticsCsp([process.env.GA_MEASUREMENT_ID && ga4({ id: process.env.GA_MEASUREMENT_ID })]);
 * const policy = `script-src 'self' ${scriptSrc.join(' ')}; connect-src 'self' ${connectSrc.join(' ')}`;
 * ```
 *
 * It reads the providers' data only, so it runs in Node too, e.g. in a server or a build script that writes the
 * policy.
 *
 * @param providers The providers, falsy entries for ones that are off
 * @returns The sources, by directive
 */
export function analyticsCsp(providers: readonly AnalyticsProviderInput[]): AnalyticsCspSources {
  const csps = compact(providers).map(provider => provider.csp);
  const sources = (pick: (csp: (typeof csps)[number]) => readonly string[] | undefined) => [...new Set(csps.flatMap(csp => pick(csp) ?? []))];

  return { scriptSrc: sources(csp => csp.scriptSrc), connectSrc: sources(csp => csp.connectSrc), imgSrc: sources(csp => csp.imgSrc) };
}
