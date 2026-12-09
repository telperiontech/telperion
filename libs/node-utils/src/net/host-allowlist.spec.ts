import { HostAllowlist } from './host-allowlist';

describe('HostAllowlist', () => {
  it('admits every host when empty', () => {
    const list = HostAllowlist.from([]);

    expect(list.size).toBe(0);
    expect(list.admits('anything.example.net')).toBe(true);
    expect(list.admits('10.0.0.1')).toBe(true);
  });

  it('admits a listed host exactly, case-insensitively', () => {
    const list = HostAllowlist.from(['IdP.example.com']);

    expect(list.admits('idp.example.com')).toBe(true);
    expect(list.admits('IDP.EXAMPLE.COM')).toBe(true);
    expect(list.admits('example.com')).toBe(false);
    expect(list.admits('sub.idp.example.com')).toBe(false);
    expect(list.admits('idp.example.com.evil.example.net')).toBe(false);
    expect(list.admits('evilidp.example.com')).toBe(false);
  });

  it('admits the subdomains of a wildcard at any depth, not the domain itself', () => {
    const list = HostAllowlist.from(['*.example.org']);

    expect(list.admits('tenant.example.org')).toBe(true);
    expect(list.admits('a.b.Example.ORG')).toBe(true);
    expect(list.admits('example.org')).toBe(false);
    expect(list.admits('badexample.org')).toBe(false);
    expect(list.admits('example.org.example.net')).toBe(false);
  });

  it('ignores a trailing dot and URL brackets', () => {
    const list = HostAllowlist.from(['idp.example.com.', '[2001:db8::1]', '*.example.org']);

    expect(list.admits('idp.example.com.')).toBe(true);
    expect(list.admits('idp.example.com')).toBe(true);
    expect(list.admits('[2001:db8::1]')).toBe(true);
    expect(list.admits('2001:db8::1')).toBe(true);
    expect(list.admits('tenant.example.org.')).toBe(true);
  });

  it('admits listed IP addresses', () => {
    const list = HostAllowlist.from(['203.0.113.10', '2001:db8::1']);

    expect(list.admits('203.0.113.10')).toBe(true);
    expect(list.admits('[2001:db8::1]')).toBe(true);
    expect(list.admits('203.0.113.11')).toBe(false);
  });

  it('counts duplicates once', () => {
    expect(HostAllowlist.from(['idp.example.com', 'IDP.example.com.', ' idp.example.com ']).size).toBe(1);
  });

  it.each(['idp.example.com', '*.example.com', 'localhost', 'xn--bcher-kva.example', '10.0.0.1', '::1', '[::1]'])(
    'accepts the entry %s',
    (entry) => {
      expect(HostAllowlist.isEntry(entry)).toBe(true);
    },
  );

  it.each(['', '*', '*.', '*.*.example.com', 'a.*.example.com', 'https://idp.example.com', 'idp.example.com/path', 'idp.example.com:443', 'user@idp.example.com', 'exa mple.com', 'bücher.example', '*.10.0.0.1', '*.::1', '*.1'])(
    'refuses the entry %j',
    (entry) => {
      expect(HostAllowlist.isEntry(entry)).toBe(false);
      expect(() => HostAllowlist.from([entry])).toThrow(TypeError);
    },
  );

  it('does not tell the refused entry', () => {
    expect(() => HostAllowlist.from(['secret-looking value'])).toThrow(expect.objectContaining({ message: expect.not.stringContaining('secret') }));
  });
});
