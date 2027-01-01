import { MavenPath } from './maven-path';

describe('MavenPath', () => {
  it.each([
    ['com/acme/sdk/1.2.3/sdk-1.2.3.aar', { name: 'com.acme:sdk', version: '1.2.3', file: 'sdk-1.2.3.aar', checksum: undefined }],
    ['com/acme/sdk/1.2.3/sdk-1.2.3-sources.jar.sha512', { name: 'com.acme:sdk', version: '1.2.3', file: 'sdk-1.2.3-sources.jar', checksum: 'sha512' }],
    ['com/acme/sdk/1.2.3/sdk-1.2.3.pom.asc', { file: 'sdk-1.2.3.pom.asc' }],
    ['com/acme/sdk/1.2.3/sdk-1.2.3.pom.asc.md5', { file: 'sdk-1.2.3.pom.asc', checksum: 'md5' }],
    ['com/acme/sdk/1.2.3/sdk-1.2.3-linux-x86_64.tar.gz', { file: 'sdk-1.2.3-linux-x86_64.tar.gz' }],
    ['com/acme/a.b-c_d/1.0+build.5-rc.1/a.b-c_d-1.0+build.5-rc.1.jar', { name: 'com.acme:a.b-c_d', version: '1.0+build.5-rc.1' }],
    ['com/acme/sdk/maven-metadata.xml', { name: 'com.acme:sdk', version: undefined, file: 'maven-metadata.xml' }],
    ['com/acme/sdk/maven-metadata.xml.sha256', { name: 'com.acme:sdk', version: undefined, checksum: 'sha256' }],
    ['com/%61cme/sdk/maven-metadata.xml', { name: 'com.acme:sdk' }],
  ])('reads %s', (path, expected) => {
    expect(MavenPath.parse(path)).toMatchObject(expected);
  });

  it.each([
    '',
    'sdk',
    'maven-metadata.xml',
    'sdk/maven-metadata.xml',
    'com/acme/sdk/1.2.3/',
    'com/acme/sdk/1.2.3',
    'com//acme/sdk/maven-metadata.xml',
    '/com/acme/sdk/maven-metadata.xml',
    'com/acme/../acme/sdk/maven-metadata.xml',
    'com/acme/%2e%2e/acme/sdk/maven-metadata.xml',
    'com/acme/./sdk/maven-metadata.xml',
    // Another spelling of a path that exists
    'com.acme/sdk/maven-metadata.xml',
    'com/acme%2fsdk/maven-metadata.xml',
    'com%2Facme/sdk/1.2.3/sdk-1.2.3.aar',
    'com/acme/sdk/1.2.3%2fsdk-1.2.3.aar',
    'com/acme/sdk/1.2.3/sdk-1.2.3.aar%5c..%5cx',
    'com/acme/sdk/1.2.3/sdk-1.2.3.aar%00.txt',
    'com/acme/sdk/%252e%252e/sdk-1.2.3.aar',
    'com/acme/sdk/%zz/sdk-1.2.3.aar',
    'com/acme/sdk/1.2..3/sdk-1.2..3.aar',
    'com/acme/sdk/1.2.3/sdk-1.2.4.aar',
    'com/acme/sdk/1.2.3/sdk-1.2.34.aar',
    'com/acme/sdk/1.2/sdk-1.2.3.aar',
    'com/acme/sdk/1.2.3/other-1.2.3.aar',
    'com/acme/sdk/1.2.3/sdk-1.2.3',
    'com/acme/sdk/1.2.3/sdk-1.2.3.aar.sha1.sha1',
    'com/acme/sdk/1.2.3/sdk-1.2.3.aar.',
    'com/acme/sdk/[1,2)/sdk-[1,2).aar',
    'com/acme/s dk/maven-metadata.xml',
    'com/acme/ŝdk/maven-metadata.xml',
    'com/acme/-sdk/maven-metadata.xml',
    `com/acme/${'s'.repeat(161)}/maven-metadata.xml`,
  ])('finds no meaning in %j', path => {
    expect(MavenPath.parse(path)).toBeUndefined();
  });

  it('answers long hostile paths quickly', () => {
    const started = performance.now();

    expect(MavenPath.parse(`com/acme/sdk/1/sdk-1${'-a.a'.repeat(20_000)}!`)).toBeUndefined();
    expect(MavenPath.parse('a/'.repeat(50_000))).toBeUndefined();
    expect(performance.now() - started).toBeLessThan(500);
  });

  it.each([
    ['1.0-SNAPSHOT', true],
    ['1.0-snapshot', true],
    ['1.0-20270101.120000-1', true],
    ['1.0', false],
    ['1.0-beta.1', false],
  ])('knows a snapshot: %s', (version, expected) => {
    expect(MavenPath.isSnapshot(version)).toBe(expected);
  });
});
