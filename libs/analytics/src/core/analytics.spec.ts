import { BehaviorSubject, firstValueFrom, Subject, type Subscription } from 'rxjs';
import { afterEach, describe, expect, it } from 'vitest';

import { memoryPage } from '@telperion/analytics/testing/memory-page';
import { recordingProvider } from '@telperion/analytics/testing/recording-provider';

import { Analytics } from './analytics';
import type { AnalyticsPurposes } from './purposes';

declare module './events' {
  interface AnalyticsEvents {
    plan_chosen: { plan: string };
  }
}

describe('Analytics', () => {
  let subscription: Subscription | undefined;

  afterEach(() => subscription?.unsubscribe());

  /** The providers arrive on a later task, as from a Promise */
  const settle = () => new Promise(resolve => setTimeout(resolve));

  async function setup(initial: AnalyticsPurposes = {}, provider = recordingProvider()) {
    const purposes = new BehaviorSubject<AnalyticsPurposes>(initial);
    const pages = new Subject<string>();
    const page = memoryPage();
    const analytics = new Analytics({ purposes, pages, providers: [provider], page });

    subscription = analytics.run().subscribe();
    await settle();

    return { analytics, purposes, pages, provider, page };
  }

  it('installs nothing and sends nothing before consent, and forgets cookies on start', async () => {
    const { analytics, pages, provider } = await setup();

    pages.next('/');
    analytics.track('plan_chosen', { plan: 'pro' });

    expect(provider.calls).toEqual([{ type: 'forget' }]);
  });

  it('installs on the first grant and sends the current page', async () => {
    const { purposes, pages, provider } = await setup();

    pages.next('/drops/:id');
    purposes.next({ analytics: true });

    expect(provider.calls).toEqual([
      { type: 'forget' },
      { type: 'install' },
      { type: 'purposes', granted: { analytics: true } },
      { type: 'pageView', view: { path: '/drops/:id', location: 'https://app.example.com/drops/:id', title: '/drops/:id' } },
    ]);
  });

  it('sends every later page and event while granted', async () => {
    const { analytics, pages, provider } = await setup({ analytics: true });

    pages.next('/');
    pages.next('/plan');
    analytics.track('plan_chosen', { plan: 'pro' });

    expect(provider.pageViews.map(view => view.path)).toEqual(['/', '/plan']);
    expect(provider.events).toEqual([{ name: 'plan_chosen', params: { plan: 'pro' } }]);
  });

  it('stops sending and forgets when consent is taken back, and installs only once', async () => {
    const { analytics, purposes, pages, provider } = await setup({ analytics: true });

    pages.next('/');
    purposes.next({ analytics: false });
    pages.next('/plan');
    analytics.track('plan_chosen', { plan: 'free' });
    purposes.next({ analytics: true });

    expect(provider.calls.map(call => call.type)).toEqual(['install', 'purposes', 'pageView', 'forget', 'purposes', 'purposes', 'pageView']);
    expect(provider.pageViews.map(view => view.path)).toEqual(['/', '/plan']);
  });

  it('ignores answers that grant the same purposes', async () => {
    const { purposes, provider } = await setup({ analytics: true });

    purposes.next({ analytics: true, ads: false });
    purposes.next({ analytics: true });

    expect(provider.calls.map(call => call.type)).toEqual(['install', 'purposes']);
  });

  it('requires every purpose of a provider', async () => {
    const { purposes, provider } = await setup({ analytics: true }, recordingProvider({ requires: ['analytics', 'ads'] }));

    expect(provider.calls).toEqual([{ type: 'forget' }]);
    purposes.next({ analytics: true, ads: true });
    expect(provider.calls.map(call => call.type)).toEqual(['forget', 'install', 'purposes']);
  });

  it('leaves out falsy providers and waits for providers given later', async () => {
    const provider = recordingProvider();
    const providers = new Subject<(typeof provider | '')[]>();
    const pages = new Subject<string>();
    const analytics = new Analytics({ purposes: new BehaviorSubject({ analytics: true }), pages, providers, page: memoryPage() });

    subscription = analytics.run().subscribe();

    const enabled = firstValueFrom(analytics.enabled);

    pages.next('/');
    providers.next(['', provider]);

    await expect(enabled).resolves.toBe(true);
    expect(provider.calls.map(call => call.type)).toEqual(['install', 'purposes', 'pageView']);
    await expect(firstValueFrom(new Analytics({ purposes: new Subject(), pages: new Subject(), providers: [false] }).enabled)).resolves.toBe(false);
  });
});
