import { describe, expect, it } from 'vitest';

import { ga4 } from '@telperion/analytics/ga4/ga4';
import { recordingProvider } from '@telperion/analytics/testing/recording-provider';

import { analyticsCsp } from './analytics-csp';

describe('analyticsCsp', () => {
  it('names no source when every provider is off', () => {
    expect(analyticsCsp(['', undefined, false])).toEqual({ scriptSrc: [], connectSrc: [], imgSrc: [] });
  });

  it("joins the providers' sources, each once", () => {
    const other = recordingProvider({ csp: { scriptSrc: ['https://stats.example.com'], connectSrc: ['https://*.google-analytics.com'] } });

    expect(analyticsCsp([ga4({ id: 'G-TEST000000' }), other])).toEqual({
      scriptSrc: ['https://www.googletagmanager.com', 'https://stats.example.com'],
      connectSrc: ['https://*.google-analytics.com', 'https://*.analytics.google.com', 'https://*.googletagmanager.com'],
      imgSrc: ['https://*.google-analytics.com', 'https://*.googletagmanager.com'],
    });
  });
});
