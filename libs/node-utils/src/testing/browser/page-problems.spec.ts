import { EventEmitter } from 'node:events';

import type { Page } from 'puppeteer-core';

import { type PageProblem, PageProblems } from './page-problems';

describe('PageProblems', () => {
  let page: EventEmitter;
  const watch = (options?: PageProblems.Options) => {
    const problems = new PageProblems(options);
    problems.watch(page as unknown as Page);

    return problems.list;
  };
  const log = (type: string, text: string) => page.emit('console', { type: () => type, text: () => text });
  const fail = (url: string, errorText: string) => page.emit('requestfailed', { url: () => url, failure: () => ({ errorText }) });
  const answer = (status: number, url: string) => page.emit('response', { status: () => status, url: () => url });

  beforeEach(() => {
    page = new EventEmitter();
  });

  it('should record uncaught errors, console errors, failed requests and error answers', () => {
    const problems = watch();

    page.emit('exception', { text: () => 'Error: boom' });
    log('error', 'broken');
    fail('https://a.example.com/x', 'net::ERR_FAILED');
    answer(500, 'https://a.example.com/api');

    expect(problems).toEqual(['script: Error: boom', 'console: broken', 'request: net::ERR_FAILED https://a.example.com/x', 'response: 500 https://a.example.com/api']);
  });

  it('should pass over what is no problem', () => {
    const problems = watch();

    log('warn', 'careful');
    log('error', 'Failed to load resource: the server responded with a status of 500 ()');
    fail('https://a.example.com/x', 'net::ERR_ABORTED');
    answer(304, 'https://a.example.com/api');
    answer(404, 'https://a.example.com/favicon.ico?v=1');

    expect(problems).toEqual([]);
  });

  it('should leave out what the product expects', () => {
    const seen: PageProblem[] = [];
    const problems = watch({ ignore: problem => seen.push(problem) > 0 && problem.status === 401 });

    answer(401, 'https://a.example.com/me');
    answer(403, 'https://a.example.com/me');

    expect(problems).toEqual(['response: 403 https://a.example.com/me']);
    expect(seen[0]).toEqual({ kind: 'response', message: '401', url: 'https://a.example.com/me', status: 401 });
  });
});
