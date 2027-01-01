import { SwiftPath } from './swift-path';
import { SwiftRepository } from './swift-repository';

describe('SwiftPath', () => {
  it.each([
    ['login', 'login', '', ''],
    ['identifiers', 'identifiers', '', ''],
    ['acme/sdk', 'versions', 'acme.sdk', ''],
    ['acme-2/my_Sdk-x.json', 'versions', 'acme-2.my_sdk-x', ''],
    ['acme/sdk/1.2.3', 'version', 'acme.sdk', '1.2.3'],
    ['acme/sdk/1.2.3-rc.1+b.json', 'version', 'acme.sdk', '1.2.3-rc.1+b'],
    ['acme/sdk/1.2.3-rc.json', 'version', 'acme.sdk', '1.2.3-rc'],
    ['acme/sdk/1.2.3.zip', 'archive', 'acme.sdk', '1.2.3'],
    ['acme/sdk/1.2.3/Package.swift', 'manifest', 'acme.sdk', '1.2.3'],
    ['login/sdk', 'versions', 'login.sdk', ''],
  ])('reads %s', (path, kind, name, version) => {
    expect(SwiftPath.parse(path)).toMatchObject({ kind, name, version });
  });

  it.each(['', '/', 'acme', 'acme/', 'acme/sdk/', 'acme//1.0.0', 'acme/sdk/v1.0.0', 'acme/sdk/1.0', 'acme/sdk/1.0.0/', 'acme/sdk/1.0.0.zip.zip', 'acme/sdk/1.0.0-a.zip.json', 'acme/sdk/1.0.0/package.swift', 'acme/sdk%2e/1.0.0', 'acme/s.dk', '-a/sdk', 'a--b/sdk', 'acme/sdk__x', `${'a'.repeat(40)}/sdk`, `acme/${'a'.repeat(101)}`, 'acme/sdk/1.0.0\n'])(
    'finds no meaning in %j',
    path => {
      expect(SwiftPath.parse(path)).toBeUndefined();
    },
  );

  it('tells its parts', () => {
    expect(SwiftPath.parse('Acme/Sdk/1.2.3.zip')).toMatchObject({ artifact: 'sdk', folder: 'acme/sdk/1.2.3' });
  });
});

describe('SwiftRepository', () => {
  it.each(['https://git.example.com/acme/sdk', 'http://git.example.com/acme/sdk.git', 'https://user:pass@git.example.com/acme/sdk.git/', 'ssh://git@git.example.com:2222/acme/sdk', 'git@git.example.com:acme/sdk.git', 'https://GIT.example.com:8443/Acme/SDK', 'git.example.com/acme/sdk'])(
    'reads %s',
    url => {
      expect(SwiftRepository.keyOf(url)).toBe('git.example.com/acme/sdk');
    },
  );

  it.each(['', 'sdk', 'https://', 'https://git.example.com', 'https://git.example.com/', 'file:///acme/sdk', 'https://git.example.com/a b', 'https://git.example.com/a?b', `https://git.example.com/${'/'.repeat(5000)}x`])('reads no repository in %j', url => {
    expect(SwiftRepository.keyOf(url)).toBeUndefined();
  });
});
