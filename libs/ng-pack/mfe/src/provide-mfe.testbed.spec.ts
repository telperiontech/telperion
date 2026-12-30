import { Location } from '@angular/common';
import { Component, ErrorHandler, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { provideRouter, Router } from '@angular/router';
import type { MfeNavigation, MfeProps } from '@telperion/mfe';
import { type FakeShell, fakeShell } from '@telperion/mfe/testing';

import { provideMfe } from './provide-mfe';

@Component({ template: '' })
class Page {}

describe('provideMfe', () => {
  const free = signal(true);
  const errors = { handleError: vi.fn() };
  const flush = () => new Promise(resolve => setTimeout(resolve));

  beforeEach(() => {
    free.set(true);
    errors.handleError.mockReset();
  });

  /** A remote at `url`, after its first navigation */
  async function start(url: string, change: (props: MfeProps) => MfeProps = props => props) {
    const shell = fakeShell({ basePath: '/calendar', url, context: null });

    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'day/:day', component: Page, title: 'Day', canDeactivate: [() => free()] },
          { path: 'old', redirectTo: 'day/1' },
          { path: '**', component: Page },
        ]),
        provideMfe(change(shell.props)),
        { provide: ErrorHandler, useValue: errors },
      ],
    });

    const router = TestBed.inject(Router);

    router.initialNavigation();
    await flush();

    return { shell, router, go: (address: string) => (shell.go(address), flush()) };
  }

  /** The address of the shell and that of the remote's router */
  const places = ({ shell, router }: { shell: FakeShell<unknown>; router: Router }) => [shell.url, router.url];

  it('starts at the address of the shell, and changes nothing about it', async () => {
    const remote = await start('/calendar/day/5?view=week#today');

    expect(places(remote)).toEqual(['/calendar/day/5?view=week#today', '/day/5?view=week#today']);
    expect(remote.shell.history).toHaveLength(1);
  });

  it('writes no slash behind the base path for the first page', async () => {
    const remote = await start('/calendar');

    expect(remote.shell.history).toEqual(['/calendar']);
    await remote.router.navigateByUrl('/day/1');
    await remote.router.navigateByUrl('/?view=week');
    expect(remote.shell.history).toEqual(['/calendar', '/calendar/day/1', '/calendar?view=week']);
  });

  it('asks the shell for every change, and replaces a redirect at the start', async () => {
    const remote = await start('/calendar/old');

    expect(remote.shell.history).toEqual(['/calendar/day/1']);
    await remote.router.navigateByUrl('/day/2');
    await remote.router.navigateByUrl('/day/3', { replaceUrl: true });
    expect(remote.shell.history).toEqual(['/calendar/day/1', '/calendar/day/3']);
  });

  it('follows the shell', async () => {
    const remote = await start('/calendar');

    await remote.go('/calendar/day/5#a');
    expect(remote.router.url).toBe('/day/5#a');
    await remote.go('/calendar/day/5#b');
    expect(remote.router.url).toBe('/day/5#b');
    expect(remote.shell.history).toEqual(['/calendar', '/calendar/day/5#a', '/calendar/day/5#b']);
  });

  it('stays where it is when the shell leaves its pages', async () => {
    const remote = await start('/calendar/day/5');

    await remote.go('/mail');
    expect(places(remote)).toEqual(['/mail', '/day/5']);
  });

  it('returns to where the shell is when the shell refuses', async () => {
    const remote = await start('/calendar/day/1');

    remote.shell.refuse();
    await remote.router.navigateByUrl('/day/2');
    await flush();
    expect(places(remote)).toEqual(['/calendar/day/1', '/day/1']);
    expect(remote.shell.history).toHaveLength(1);
  });

  it('does not take a navigation that another took the place of for a refusal', async () => {
    const answers = [Promise.withResolvers<boolean>(), Promise.withResolvers<boolean>()];
    const pending = answers.values();
    const navigate = vi.fn<MfeNavigation['navigate']>(() => pending.next().value!.promise);
    const remote = await start('/calendar', props => ({ ...props, navigation: { ...props.navigation, navigate } }));

    await remote.router.navigateByUrl('/day/1');
    await remote.router.navigateByUrl('/day/2');
    answers[0].resolve(false);
    await flush();
    expect(remote.router.url).toBe('/day/2');
    answers[1].resolve(false);
    await vi.waitFor(() => expect(remote.router.url).toBe('/'));
  });

  it('reports a navigation that failed in the shell, and takes it for a refusal', async () => {
    const navigate = vi.fn<MfeNavigation['navigate']>().mockRejectedValue(new Error('broken'));
    const remote = await start('/calendar', props => ({ ...props, navigation: { ...props.navigation, navigate } }));

    await remote.router.navigateByUrl('/day/1');
    await flush();
    expect(remote.router.url).toBe('/');
    expect(errors.handleError.mock.calls).toEqual([[new Error('broken')]]);
  });

  it('takes the shell back when a guard of the remote refuses', async () => {
    const remote = await start('/calendar/day/1');

    free.set(false);
    await remote.go('/calendar/day/2');
    // The guards of a page run for another component only
    await remote.go('/calendar/week');
    expect(places(remote)).toEqual(['/calendar/day/2', '/day/2']);
    // The entry of the page it could not go to is replaced
    expect(remote.shell.history).toEqual(['/calendar/day/1', '/calendar/day/2', '/calendar/day/2']);
  });

  it('goes back in the history of the browser', async () => {
    const go = vi.spyOn(history, 'go').mockReturnValue(undefined);

    await start('/calendar');
    TestBed.inject(Location).back();
    TestBed.inject(Location).forward();
    expect(go.mock.calls).toEqual([[-1], [1]]);
  });

  it('names the page through the shell, also with the title of a route', async () => {
    const { shell } = await start('/calendar/day/5');

    expect(shell.title).toBe('Day');
    TestBed.inject(Title).setTitle('Friday');
    expect(shell.title).toBe('Friday');
    expect(document.title).not.toBe('Friday');
  });
});
