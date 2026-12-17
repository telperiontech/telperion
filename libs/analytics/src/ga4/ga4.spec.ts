import { describe, expect, it } from 'vitest';

import { memoryPage } from '@telperion/analytics/testing/memory-page';

import { ga4ConsentMode } from './consent-mode';
import { ga4 } from './ga4';

describe('ga4', () => {
  const commands = (page: ReturnType<typeof memoryPage>) => (page.globals['dataLayer'] as IArguments[]).map(args => Array.from(args));
  const denied = ga4ConsentMode({});

  it('sets up the dataLayer with consent denied, configures the tag, then loads gtag.js', () => {
    const page = memoryPage({ referrer: 'https://search.example.com' });

    ga4({ id: 'G-TEST000000' }).install(page);

    expect(commands(page)).toEqual([
      ['consent', 'default', denied],
      ['js', expect.any(Date)],
      [
        'config',
        'G-TEST000000',
        {
          send_page_view: false,
          allow_google_signals: false,
          allow_ad_personalization_signals: false,
          page_location: 'https://app.example.com/',
          page_referrer: 'https://search.example.com',
        },
      ],
    ]);
    expect(page.globals['gtag']).toBeTypeOf('function');
    expect(page.scripts).toEqual(['https://www.googletagmanager.com/gtag/js?id=G-TEST000000']);
  });

  it('sends consent updates, page views and events as gtag commands', () => {
    const page = memoryPage();
    const session = ga4({ id: 'G-TEST000000', config: { debug_mode: true } }).install(page);

    session.purposes({ analytics: true });
    session.pageView({ path: '/pay', location: 'https://app.example.com/pay', title: '/pay' });
    session.event({ name: 'plan_chosen', params: { plan: 'pro' } });

    expect(commands(page)[2][2]).toMatchObject({ debug_mode: true, send_page_view: false });
    expect(commands(page).slice(3)).toEqual([
      ['consent', 'update', { ...denied, analytics_storage: 'granted' }],
      ['event', 'page_view', { page_path: '/pay', page_location: 'https://app.example.com/pay', page_title: '/pay' }],
      ['event', 'plan_chosen', { plan: 'pro' }],
    ]);
  });

  it('keeps working when gtag.js is blocked', async () => {
    const page = memoryPage({ blocked: true });

    expect(() => ga4({ id: 'G-TEST000000' }).install(page)).not.toThrow();
    await Promise.resolve();
  });

  it("forgets GA's cookies", () => {
    const page = memoryPage();

    ga4({ id: 'G-TEST000000' }).forget(page);

    const [pattern] = page.expired;
    expect(['_ga', '_ga_ABC123', '_gat', '_gid', 'session'].filter(name => pattern.test(name))).toEqual(['_ga', '_ga_ABC123']);
  });
});

describe('ga4ConsentMode', () => {
  it('maps purposes to Consent Mode v2 signals', () => {
    expect(ga4ConsentMode({ analytics: true, ads: true, functional: true })).toEqual({
      analytics_storage: 'granted',
      ad_storage: 'granted',
      ad_user_data: 'granted',
      ad_personalization: 'granted',
      functionality_storage: 'granted',
      personalization_storage: 'granted',
      security_storage: 'granted',
    });
    expect(ga4ConsentMode({ ads: true })).toMatchObject({ analytics_storage: 'denied', ad_storage: 'granted', functionality_storage: 'denied' });
  });
});
