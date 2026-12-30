import { fakeShell } from './fake-shell';

describe('fakeShell', () => {
  it('starts at the base path, or where it is told to', () => {
    expect(fakeShell({ basePath: '/billing', context: null }).url).toBe('/billing');
    expect(fakeShell({ basePath: '/billing', url: '/billing/plan', context: null }).url).toBe('/billing/plan');
  });

  it('gives the remote what a shell gives, and remembers what it did', async () => {
    const shell = fakeShell({ basePath: '/billing', context: 'services' });
    const { props } = shell;
    const seen: string[] = [];

    props.navigation.url$.subscribe(url => seen.push(url));
    await expect(props.navigation.navigate('/billing/plan')).resolves.toBe(true);
    await props.navigation.navigate('/billing/plan?tab=a', { replace: true });
    await props.navigation.navigate('/billing/plan?tab=a');
    shell.go('/billing');
    props.setTitle('Billing');

    expect(props).toMatchObject({ basePath: '/billing', context: 'services' });
    expect(shell.history).toEqual(['/billing', '/billing/plan?tab=a', '/billing']);
    expect(seen).toEqual(['/billing', '/billing/plan', '/billing/plan?tab=a', '/billing']);
    expect(shell.title).toBe('Billing');
  });

  it('refuses one navigation when told to', async () => {
    const shell = fakeShell({ context: null });

    shell.refuse();
    await expect(shell.props.navigation.navigate('/a')).resolves.toBe(false);
    expect(shell.url).toBe('/');
    await expect(shell.props.navigation.navigate('/a')).resolves.toBe(true);
  });

  it('changes the theme and the language', () => {
    const shell = fakeShell({ context: null });
    const seen: string[] = [];

    shell.props.theme$.subscribe(theme => seen.push(theme));
    shell.props.language$.subscribe(language => seen.push(language));
    shell.setTheme('dark');
    shell.setLanguage('tr');
    expect(seen).toEqual(['light', 'en', 'dark', 'tr']);
  });
});
