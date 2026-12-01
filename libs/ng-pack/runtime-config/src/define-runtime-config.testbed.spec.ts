import { ApplicationInitStatus } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';

import { defineRuntimeConfig, provideRuntimeConfig } from './define-runtime-config';

interface Env {
  apiBaseUrl: string;
}

const normalize = (raw: unknown): Env => ({ apiBaseUrl: String((raw as Partial<Env>).apiBaseUrl ?? '').replace(/\/+$/, '') });

/** Lets the fetch promise and the resource's effects settle */
async function settle() {
  await new Promise(resolve => setTimeout(resolve, 0));
  TestBed.tick();
  await new Promise(resolve => setTimeout(resolve, 0));
  TestBed.tick();
}

describe('defineRuntimeConfig', () => {
  const fetchMock = vi.fn<Parameters<typeof fetch>, ReturnType<typeof fetch>>();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('loads and normalizes the config once', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ apiBaseUrl: 'https://api.example.com/' })));

    const AppConfig = defineRuntimeConfig({ normalize });
    const config = TestBed.inject(AppConfig);

    expect(config.loaded()).toBe(false);
    expect(config.value()).toBeUndefined();

    const value = firstValueFrom(config.value$);
    await settle();

    await expect(value).resolves.toEqual({ apiBaseUrl: 'https://api.example.com' });
    expect(config.value()).toEqual({ apiBaseUrl: 'https://api.example.com' });
    expect(config.loaded()).toBe(true);
    expect(config.error()).toBeNull();
    await expect(firstValueFrom(config.value$)).resolves.toEqual({ apiBaseUrl: 'https://api.example.com' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe('/environment.json');
  });

  it('reports a failed load', async () => {
    fetchMock.mockResolvedValue(new Response('not found', { status: 404 }));

    const AppConfig = defineRuntimeConfig({ url: '/config.json', normalize });
    const config = TestBed.inject(AppConfig);
    const rejected = expect(firstValueFrom(config.value$)).rejects.toThrow('Could not load /config.json (404)');
    await settle();

    await rejected;
    expect(config.loaded()).toBe(false);
    expect(config.value()).toBeUndefined();
    expect(config.error()).toBeInstanceOf(Error);
  });

  it('holds the app start until the config is loaded', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ apiBaseUrl: 'https://api.example.com' })));

    const AppConfig = defineRuntimeConfig({ normalize });

    TestBed.configureTestingModule({ providers: [provideRuntimeConfig(AppConfig)] });

    const status = TestBed.inject(ApplicationInitStatus);
    await settle();
    await status.donePromise;

    expect(status.done).toBe(true);
    expect(TestBed.inject(AppConfig).value()).toEqual({ apiBaseUrl: 'https://api.example.com' });
  });
});
