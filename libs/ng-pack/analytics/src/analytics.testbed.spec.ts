import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import type { AnalyticsPurposes } from '@telperion/analytics';
import { memoryPage } from '@telperion/analytics/testing/memory-page';
import { recordingProvider } from '@telperion/analytics/testing/recording-provider';
import { Subject } from 'rxjs';

import { AnalyticsService } from './analytics.service';
import { provideAnalytics, provideAnalyticsTesting } from './provide-analytics';

declare module '@telperion/analytics/core/events' {
  interface AnalyticsEvents {
    plan_chosen: { plan: string };
  }
}

@Component({ template: '' })
class Page {}

describe('provideAnalytics', () => {
  async function setup(providers: Parameters<typeof provideAnalytics>[0]['providers'] = [recordingProvider()]) {
    const purposes = signal<AnalyticsPurposes>({});
    const page = memoryPage();

    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: '', component: Page },
          { path: 'drops/:id', component: Page },
        ]),
        provideAnalytics(() => ({ purposes, providers })),
        provideAnalyticsTesting(page),
      ],
    });

    const harness = await RouterTestingHarness.create();

    return { harness, purposes, page, analytics: TestBed.inject(AnalyticsService) };
  }

  it('sends nothing before consent', async () => {
    const provider = recordingProvider();
    const { harness } = await setup([provider]);

    await harness.navigateByUrl('/drops/42?secret=1');
    TestBed.tick();

    expect(provider.calls.map(call => call.type)).toEqual(['forget']);
  });

  it('sends the current page and later navigations as route patterns once granted', async () => {
    const provider = recordingProvider();
    const { harness, purposes } = await setup([provider]);

    await harness.navigateByUrl('/drops/42?secret=1#frag');
    purposes.set({ analytics: true });
    TestBed.tick();
    await harness.navigateByUrl('/');

    expect(provider.pageViews.map(view => view.location)).toEqual(['https://app.example.com/drops/:id', 'https://app.example.com/']);
  });

  it('tracks custom events while granted', async () => {
    const provider = recordingProvider();
    const { purposes, analytics } = await setup([provider]);

    analytics.track('plan_chosen', { plan: 'free' });
    purposes.set({ analytics: true });
    TestBed.tick();
    analytics.track('plan_chosen', { plan: 'pro' });

    expect(provider.events).toEqual([{ name: 'plan_chosen', params: { plan: 'pro' } }]);
  });

  it('is enabled once providers that are on are known', async () => {
    const providers = new Subject<ReturnType<typeof recordingProvider>[]>();
    const { analytics } = await setup(providers);

    expect(analytics.enabled()).toBe(false);
    providers.next([recordingProvider()]);
    expect(analytics.enabled()).toBe(true);
  });

  it('is off with no provider', async () => {
    const { analytics } = await setup(['']);

    expect(analytics.enabled()).toBe(false);
  });
});
