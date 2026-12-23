import { Controller, Get, Header, type INestApplication, Injectable, Logger, Module, NotFoundException, Post } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import type { Request } from 'express';

import { createNotFoundFilter } from './create-not-found-filter';
import { createSpaController } from './create-spa-controller';

/** A provider `page` receives */
@Injectable()
class Pages {
  notFound(request: Request): Promise<string> {
    return Promise.resolve(`<h1>Nothing at ${request.path}</h1>`);
  }
}

@Controller('api')
class ApiController {
  @Get('thing')
  thing(): never {
    throw new NotFoundException({ code: 'not_found' });
  }

  @Post('thing')
  @Header('Cache-Control', 'public')
  submit(): never {
    throw new NotFoundException();
  }
}

describe('createNotFoundFilter', () => {
  /** What Chrome sends when a person opens an address */
  const browser = { accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8' };
  let app: INestApplication | undefined;
  let base: string;
  const start = async (filter: ReturnType<typeof createNotFoundFilter>) => {
    @Module({ controllers: [ApiController], providers: [Pages, { provide: APP_FILTER, useClass: filter }] })
    class AppModule {}

    const testing = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = testing.createNestApplication({ logger: false });
    await app.listen(0, '127.0.0.1');
    base = await app.getUrl();
  };
  const PagesFilter = () => createNotFoundFilter({ inject: [Pages], page: (request, pages: Pages) => pages.notFound(request) });

  afterEach(async () => {
    await app?.close();
    app = undefined;
    vi.restoreAllMocks();
  });

  it("answers a browser with the app's page and the page headers", async () => {
    await start(PagesFilter());

    const response = await fetch(`${base}/nowhere`, { headers: browser });

    expect(response.status).toBe(404);
    expect(response.headers.get('content-type')).toBe('text/html; charset=utf-8');
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('referrer-policy')).toBe('no-referrer');
    expect(response.headers.get('content-security-policy')).toBe(createSpaController.CONTENT_SECURITY_POLICY);
    expect(response.headers.get('vary')).toContain('Accept');
    expect(await response.text()).toBe('<h1>Nothing at /nowhere</h1>');
  });

  it("answers a browser with the page for a route's own 404 too", async () => {
    await start(PagesFilter());

    const response = await fetch(`${base}/api/thing`, { method: 'POST', headers: browser });

    expect(response.status).toBe(404);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.text()).toBe('<h1>Nothing at /api/thing</h1>');
  });

  it.each(['*/*', 'application/json', 'application/json, text/plain, */*'])('keeps the JSON answers for Accept: %s', async accept => {
    await start(PagesFilter());

    const unknown = await fetch(`${base}/nowhere`, { headers: { accept } });
    expect(unknown.status).toBe(404);
    expect(unknown.headers.get('content-security-policy')).toBeNull();
    expect(unknown.headers.get('vary')).toContain('Accept');
    expect(await unknown.json()).toEqual({ statusCode: 404, message: 'Cannot GET /nowhere', error: 'Not Found' });

    const own = await fetch(`${base}/api/thing`, { headers: { accept } });
    expect(own.status).toBe(404);
    expect(await own.json()).toEqual({ code: 'not_found' });
  });

  it('takes a policy and headers of its own, and has a plain default page', async () => {
    const policy = "default-src 'none'";
    await start(createNotFoundFilter({ contentSecurityPolicy: policy, headers: { 'X-Frame-Options': 'DENY' } }));

    const response = await fetch(`${base}/nowhere`, { headers: browser });

    expect(response.headers.get('content-security-policy')).toBe(policy);
    expect(response.headers.get('x-frame-options')).toBe('DENY');
    expect(await response.text()).toBe(createNotFoundFilter.PAGE);
  });

  it.each([
    ['throws', () => { throw new Error('no template'); }],
    ['rejects', () => Promise.reject(new Error('no template'))],
  ])('answers the JSON and logs the error when the page %s', async (_case, page: () => Promise<string>) => {
    const error = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    await start(createNotFoundFilter({ page }));

    const response = await fetch(`${base}/nowhere`, { headers: browser });

    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({ statusCode: 404 });
    expect(error).toHaveBeenCalledWith(expect.stringContaining('no template'));
  });
});
