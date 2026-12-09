import { ApplicationInitStatus, inject, InjectionToken } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom, NEVER, of, startWith, throwError } from 'rxjs';

import { defineRuntimeConfig, provideRuntimeConfig, provideRuntimeConfigSource } from './define-runtime-config';
import type { RuntimeConfigSource, RuntimeConfigSourceContext } from './runtime-config.types';

interface Env {
  apiBaseUrl: string;
}

const normalize = (raw: unknown): Env => ({ apiBaseUrl: String((raw as Partial<Env>).apiBaseUrl ?? '').replace(/\/+$/, '') });

/** Lets the source and the resource's effects settle */
async function settle() {
  await new Promise(resolve => setTimeout(resolve, 0));
  TestBed.tick();
  await new Promise(resolve => setTimeout(resolve, 0));
  TestBed.tick();
}

describe('provideRuntimeConfigSource', () => {
  const fetchMock = vi.fn<Parameters<typeof fetch>, ReturnType<typeof fetch>>();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  async function load(source: RuntimeConfigSource) {
    const AppConfig = defineRuntimeConfig({ normalize });

    TestBed.configureTestingModule({ providers: [provideRuntimeConfigSource(AppConfig, source)] });

    const config = TestBed.inject(AppConfig);
    const value = firstValueFrom(config.value$);
    await settle();

    return { config, value };
  }

  it.each<[string, RuntimeConfigSource]>([
    ['a value', () => ({ apiBaseUrl: 'https://api.example.com/' })],
    ['a Promise', () => Promise.resolve({ apiBaseUrl: 'https://api.example.com/' })],
    ['an Observable (its first value)', () => of({ apiBaseUrl: 'https://api.example.com/' }, { apiBaseUrl: 'ignored' })],
  ])('loads %s and normalizes it, without fetching', async (_, source) => {
    const { config, value } = await load(source);

    await expect(value).resolves.toEqual({ apiBaseUrl: 'https://api.example.com' });
    expect(config.value()).toEqual({ apiBaseUrl: 'https://api.example.com' });
    expect(config.loaded()).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('calls the source with the url and an abort signal', async () => {
    const source = vi.fn((_: RuntimeConfigSourceContext) => ({ apiBaseUrl: 'x' }));
    const AppConfig = defineRuntimeConfig({ url: '/config.json', normalize });

    TestBed.configureTestingModule({ providers: [provideRuntimeConfigSource(AppConfig, source)] });
    TestBed.inject(AppConfig);
    await settle();

    expect(source).toHaveBeenCalledTimes(1);
    expect(source.mock.calls[0][0].url).toBe('/config.json');
    expect(source.mock.calls[0][0].abortSignal).toBeInstanceOf(AbortSignal);
  });

  it('runs the source in an injection context', async () => {
    const BUILD_ENV = new InjectionToken<Env>('BUILD_ENV');
    const AppConfig = defineRuntimeConfig({ normalize });

    TestBed.configureTestingModule({
      providers: [
        { provide: BUILD_ENV, useValue: { apiBaseUrl: 'https://build.example.com' } },
        provideRuntimeConfigSource(AppConfig, () => inject(BUILD_ENV)),
      ],
    });

    const value = firstValueFrom(TestBed.inject(AppConfig).value$);
    await settle();

    await expect(value).resolves.toEqual({ apiBaseUrl: 'https://build.example.com' });
  });

  it.each<[string, RuntimeConfigSource]>([
    ['throws', () => { throw new Error('no config'); }],
    ['rejects', () => Promise.reject(new Error('no config'))],
    ['errors', () => throwError(() => new Error('no config'))],
  ])('reports a source that %s', async (_, source) => {
    const AppConfig = defineRuntimeConfig({ normalize });

    TestBed.configureTestingModule({ providers: [provideRuntimeConfigSource(AppConfig, source)] });

    const config = TestBed.inject(AppConfig);
    const rejected = expect(firstValueFrom(config.value$)).rejects.toThrow('no config');
    await settle();

    await rejected;
    expect(config.loaded()).toBe(false);
    expect(config.error()).toBeInstanceOf(Error);
  });

  it('reports an Observable that completes without a value', async () => {
    const AppConfig = defineRuntimeConfig({ normalize });

    TestBed.configureTestingModule({ providers: [provideRuntimeConfigSource(AppConfig, () => of())] });

    const config = TestBed.inject(AppConfig);
    const rejected = expect(firstValueFrom(config.value$)).rejects.toThrow('completed before producing a value');
    await settle();

    await rejected;
    expect(config.loaded()).toBe(false);
    expect(config.error()).not.toBeNull();
  });

  it('lets the app start right away with a server source', async () => {
    const AppConfig = defineRuntimeConfig({ normalize });

    TestBed.configureTestingModule({
      providers: [provideRuntimeConfig(AppConfig), provideRuntimeConfigSource(AppConfig, () => ({ apiBaseUrl: 'https://api.example.com' }))],
    });

    const status = TestBed.inject(ApplicationInitStatus);
    await settle();
    await status.donePromise;

    expect(status.done).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('keeps every token on its own source', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ apiBaseUrl: 'https://fetched.example.com' })));

    const ServerOnly = defineRuntimeConfig({ url: '/a.json', normalize });
    const Fetched = defineRuntimeConfig({ url: '/b.json', normalize });

    TestBed.configureTestingModule({ providers: [provideRuntimeConfigSource(ServerOnly, () => NEVER.pipe(startWith({ apiBaseUrl: 'a' })))] });

    const a = firstValueFrom(TestBed.inject(ServerOnly).value$);
    const b = firstValueFrom(TestBed.inject(Fetched).value$);
    await settle();

    await expect(a).resolves.toEqual({ apiBaseUrl: 'a' });
    await expect(b).resolves.toEqual({ apiBaseUrl: 'https://fetched.example.com' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe('/b.json');
  });
});
