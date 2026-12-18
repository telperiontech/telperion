import { describe, expect, it } from 'vitest';

import { memoryPage } from '@telperion/analytics/testing/memory-page';

import { ga4ConsentMode } from './consent-mode';
import { ga4 } from './ga4';

/** A hit's event name and page fields, as `g/collect` gets them (`en`, `dl`, `dt`, `dr`) */
interface Hit {
  readonly en: string;
  readonly dl: string;
  readonly dt: string;
  readonly dr: string;
}

/**
 * The hits gtag.js sends for these commands with a measurement id whose own container sets up the destination by
 * itself, as seen in a browser: it ignores `config` as a duplicate, sends an automatic `page_view` on load unless
 * `send_page_view: false` was `set`, and gives each hit the `set` page fields over the document's own address, title
 * and referrer. Event parameters reach only their own event; the engagement hit batched with it has the page's.
 */
function selfConfiguredHits(commands: unknown[][], document: { href: string; title: string; referrer: string }): Hit[] {
  type Fields = Readonly<Record<string, unknown>>;

  const hit = (en: string, fields: Fields): Hit => ({
    en,
    dl: String(fields['page_location'] ?? document.href),
    dt: String(fields['page_title'] ?? document.title),
    dr: String(fields['page_referrer'] ?? document.referrer),
  });
  const sends = (set: Fields, [command, name, params]: unknown[]): Hit[] =>
    ({
      js: set['send_page_view'] === false ? [] : [hit('page_view', set)],
      event: [hit(String(name), { ...set, ...(params as Fields) }), hit('user_engagement', set)],
    })[String(command)] ?? [];

  return commands.reduce<{ set: Fields; hits: Hit[] }>(
    ({ set, hits }, args) => {
      const now = args[0] === 'set' ? { ...set, ...(args[1] as Fields) } : set;

      return { set: now, hits: [...hits, ...sends(now, args)] };
    },
    { set: {}, hits: [] },
  ).hits;
}

describe('ga4', () => {
  const commands = (page: ReturnType<typeof memoryPage>) => (page.globals['dataLayer'] as IArguments[]).map(args => Array.from(args));
  const denied = ga4ConsentMode({});

  it('sets up the dataLayer with consent denied, sets and configures the tag, then loads gtag.js', () => {
    const page = memoryPage({ referrer: 'https://search.example.com' });

    ga4({ id: 'G-TEST000000' }).install(page);

    const settings = {
      send_page_view: false,
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      page_location: 'https://app.example.com/',
      page_referrer: 'https://search.example.com',
    };
    expect(commands(page)).toEqual([['consent', 'default', denied], ['set', settings], ['js', expect.any(Date)], ['config', 'G-TEST000000', settings]]);
    expect(page.globals['gtag']).toBeTypeOf('function');
    expect(page.scripts).toEqual(['https://www.googletagmanager.com/gtag/js?id=G-TEST000000']);
  });

  it('sends consent updates, page views and events as gtag commands', () => {
    const page = memoryPage();
    const session = ga4({ id: 'G-TEST000000', config: { debug_mode: true } }).install(page);

    session.purposes({ analytics: true });
    session.pageView({ path: '/pay', location: 'https://app.example.com/pay', title: '/pay' });
    session.event({ name: 'plan_chosen', params: { plan: 'pro' } });

    expect(commands(page)[1][1]).toMatchObject({ debug_mode: true, send_page_view: false });
    expect(commands(page)[3][2]).toMatchObject({ debug_mode: true, send_page_view: false });
    expect(commands(page).slice(4)).toEqual([
      ['consent', 'update', { ...denied, analytics_storage: 'granted' }],
      ['set', { page_location: 'https://app.example.com/pay', page_title: '/pay' }],
      ['event', 'page_view', { page_path: '/pay', page_location: 'https://app.example.com/pay', page_title: '/pay' }],
      ['event', 'plan_chosen', { plan: 'pro' }],
    ]);
  });

  it("sends only the app's page in every hit, also when the container ignores the config", () => {
    const page = memoryPage({ referrer: 'https://search.example.com' });
    const session = ga4({ id: 'G-TEST000000' }).install(page);
    session.purposes({ analytics: true });
    session.pageView({ path: '/pay', location: 'https://app.example.com/pay', title: '/pay' });
    session.pageView({ path: '/drops/:id', location: 'https://app.example.com/drops/:id', title: '/drops/:id' });
    expect(selfConfiguredHits(commands(page), { href: 'https://app.example.com/pay?checkout=chk_1#top', title: 'Invoice of Alice', referrer: 'https://search.example.com/q?s=alice' })).toEqual([
      { en: 'page_view', dl: 'https://app.example.com/pay', dt: '/pay', dr: 'https://search.example.com' },
      { en: 'user_engagement', dl: 'https://app.example.com/pay', dt: '/pay', dr: 'https://search.example.com' },
      { en: 'page_view', dl: 'https://app.example.com/drops/:id', dt: '/drops/:id', dr: 'https://search.example.com' },
      { en: 'user_engagement', dl: 'https://app.example.com/drops/:id', dt: '/drops/:id', dr: 'https://search.example.com' },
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
