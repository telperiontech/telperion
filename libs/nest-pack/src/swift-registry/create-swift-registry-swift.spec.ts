import { execFile } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { FilesystemArtifactStorage } from './filesystem-artifact-storage';
import { Customers, PUBLISH_TOKEN, SwiftFixture } from '../../testing/swift-registry/swift-fixture';

/**
 * The real `swift` publishes packages and resolves them in others. Needs `SWIFT_BIN`, the `swift` to run; without it
 * these tests are skipped. They keep to folders of their own: no setting, cache or Keychain of the user is touched.
 */
const SWIFT = process.env['SWIFT_BIN'];
const TIMEOUT = { timeout: 300_000 };

/** What a command did */
interface Run {
  succeeded: boolean;
  output: string;
}

describe.skipIf(!SWIFT)('createSwiftRegistry with swift', () => {
  let root: string;
  let swift: SwiftFixture;
  let url: string;
  const run = (command: string, args: readonly string[], cwd: string, environment: Record<string, string> = {}) =>
    new Promise<Run>(resolve => {
      execFile(command, args, { cwd, env: { ...process.env, ...environment }, maxBuffer: 64 * 1024 * 1024 }, (error, stdout, stderr) => resolve({ succeeded: !error, output: `${stdout}\n${stderr}` }));
    });
  const write = (files: Record<string, string>) =>
    Promise.all(Object.entries(files).map(([path, content]) => mkdir(dirname(join(root, path)), { recursive: true }).then(() => writeFile(join(root, path), content, { mode: 0o600 }))));
  const freePort = () =>
    new Promise<number>(resolve => {
      const server = createServer().listen(0, '127.0.0.1', () => {
        const { port } = server.address() as { port: number };
        server.close(() => resolve(port));
      });
    });
  /** The folders of a project, and who it signs in as. On macOS the Keychain would be used, were it not told otherwise */
  const isolated = (project: string, token: string) => [
    ...['config', 'security', 'cache'].flatMap(folder => [`--${folder}-path`, join(root, `${project}-${folder}`)]),
    ...['--netrc', '--netrc-file', join(root, `${token}.netrc`)],
    ...(process.platform === 'darwin' ? ['--disable-keychain'] : []),
  ];
  const publish = async (project: string, id: string, version: string, token = 'publisher', ...options: string[]) => {
    await mkdir(join(root, `${project}-archive`), { recursive: true });

    return run(
      SWIFT ?? '',
      ['package-registry', 'publish', id, version, '--url', url, '--allow-insecure-http', '--scratch-directory', join(root, `${project}-archive`), ...isolated(project, token), ...options],
      join(root, project),
    );
  };
  const start = (project: string, token = 'token-a', ...options: string[]) => run(SWIFT ?? '', ['run', ...isolated(project, token), ...options], join(root, project));
  /** An app that prints what the package says */
  const app = (project: string, dependency: string, product = '.product(name: "Greeting", package: "acme.greeting")') => ({
    [`${project}/Package.swift`]: `// swift-tools-version:5.9
import PackageDescription
let package = Package(name: "App", dependencies: [${dependency}], targets: [.executableTarget(name: "App", dependencies: [${product}])])
`,
    [`${project}/Sources/App/main.swift`]: 'import Greeting\nprint(Greeting.text)\n',
    [`${project}/.swiftpm/configuration/registries.json`]: JSON.stringify({ registries: { acme: { url }, ...(dependency.includes('url:') ? { '[default]': { url } } : {}) }, version: 1 }),
  });

  beforeAll(async () => {
    const port = await freePort();
    const customers = new Customers();
    root = await mkdtemp(join(tmpdir(), 'swift-registry-'));
    url = `http://127.0.0.1:${port}`;
    customers.artifacts = new FilesystemArtifactStorage(join(root, 'storage'));
    swift = await SwiftFixture.start({ url: () => url, canRead: ({ id }, name) => id === 'a' && ['acme.greeting', 'acme.binary'].includes(name) }, customers, port);

    await write({
      ...Object.fromEntries(
        Object.entries({ publisher: PUBLISH_TOKEN, 'token-a': 'token-a', 'token-b': 'token-b', guess: 'guess' }).map(([name, token]) => [`${name}.netrc`, `machine 127.0.0.1 login token password ${token}\n`]),
      ),
      'greeting/Package.swift': `// swift-tools-version:5.9
import PackageDescription
let package = Package(name: "greeting", products: [.library(name: "Old", targets: ["Greeting"])], targets: [.target(name: "Greeting")])
`,
      // What the swift that runs these tests reads in the place of Package.swift
      'greeting/Package@swift-5.10.swift': `// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "greeting", products: [.library(name: "Greeting", targets: ["Greeting"])], targets: [.target(name: "Greeting")])
`,
      'greeting/Sources/Greeting/Greeting.swift': 'public enum Greeting { public static let text = "hello from the registry" }\n',
      'greeting/package-metadata.json': JSON.stringify({ description: 'Greets', repositoryURLs: ['https://git.example.com/acme/greeting.git'] }),
      ...app('by-id', '.package(id: "acme.greeting", from: "1.0.0")'),
      ...app('other-case', '.package(id: "Acme.Greeting", exact: "1.0.0")', '.product(name: "Greeting", package: "Acme.Greeting")'),
      ...app('by-url', '.package(url: "https://git.example.com/acme/greeting", from: "1.0.0")', '.product(name: "Greeting", package: "greeting")'),
      ...app('stranger', '.package(id: "acme.greeting", from: "1.0.0")'),
      ...app('anonymous', '.package(id: "acme.greeting", from: "1.0.0")'),
    });
  });

  afterAll(async () => {
    await swift.close();
    await rm(root, { recursive: true, force: true, maxRetries: 5 });
  });

  it('publishes a package with its metadata and manifests', TIMEOUT, async () => {
    const published = await publish('greeting', 'acme.greeting', '1.0.0');

    expect(published.output).toContain('was successfully published');
    expect(await swift.customers.store.version('acme.greeting', '1.0.0')).toMatchObject({
      manifests: [{ file: 'Package.swift', toolsVersion: '5.9' }, { file: 'Package@swift-5.10.swift', toolsVersion: '5.10' }],
      metadata: { description: 'Greets' },
      repositories: ['git.example.com/acme/greeting'],
    });
  });

  it('refuses a change of a published version, and a token that does not publish', TIMEOUT, async () => {
    await cp(join(root, 'greeting'), join(root, 'changed'), { recursive: true });
    await write({ 'changed/Sources/Greeting/Greeting.swift': 'public enum Greeting { public static let text = "changed" }\n' });

    const [changed, reader] = await Promise.all([publish('changed', 'acme.greeting', '1.0.0'), cp(join(root, 'greeting'), join(root, 'reader'), { recursive: true }).then(() => publish('reader', 'acme.greeting', '1.0.1', 'token-a'))]);

    expect(changed.succeeded).toBe(false);
    expect(changed.output).toContain('acme.greeting 1.0.0 is published and never changes');
    expect(reader.succeeded).toBe(false);
    expect((await swift.customers.store.versions('acme.greeting')).map(({ version }) => version)).toEqual(['1.0.0']);
  });

  it('resolves it by its identity, in any case, and by the URL of its repository', TIMEOUT, async () => {
    const [byId, otherCase, byUrl] = await Promise.all([start('by-id'), start('other-case'), start('by-url', 'token-a', '--replace-scm-with-registry')]);

    expect(byId.output).toContain('hello from the registry');
    expect(byId.output).toContain('is not signed');
    expect(await readFile(join(root, 'by-id-security/fingerprints/acme.greeting.json'), 'utf8')).toContain(SwiftFixture.sha256(await readFile(join(root, 'greeting/Package@swift-5.10.swift'))));
    expect(otherCase.output).toContain('hello from the registry');
    expect(byUrl.output).toContain('hello from the registry');
    expect(swift.customers.downloads).toContainEqual(expect.objectContaining({ name: 'acme.greeting', version: '1.0.0', userAgent: expect.stringContaining('SwiftPackageManager') as string }));
  });

  it('refuses it without a valid token, and does not find it with one that may not see it', TIMEOUT, async () => {
    const [anonymous, stranger] = await Promise.all([start('anonymous', 'guess'), start('stranger', 'token-b')]);

    expect(anonymous).toMatchObject({ succeeded: false, output: expect.stringContaining('Invalid, revoked or expired token') as string });
    expect(stranger.succeeded).toBe(false);
    expect(stranger.output).toMatch(/not found|Not found/);
  });

  // Only Apple's linker takes an XCFramework
  it.runIf(process.platform === 'darwin')('resolves a package that holds its XCFramework', TIMEOUT, async () => {
    const framework = 'binary/Answer.xcframework/macos/Answer.framework';
    const property = (key: string, value: string) => `<key>${key}</key>${value}`;
    const list = (content: string) => `<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict>${content}</dict></plist>`;

    await write({
      'answer.c': 'int answer(void) { return 42; }\n',
      'binary/Package.swift': `// swift-tools-version:5.9
import PackageDescription
let package = Package(name: "binary", products: [.library(name: "AnswerKit", targets: ["AnswerKit"])],
  targets: [.target(name: "AnswerKit", dependencies: ["Answer"]), .binaryTarget(name: "Answer", path: "Answer.xcframework")])
`,
      'binary/Sources/AnswerKit/AnswerKit.swift': '@_exported import Answer\n',
      'binary/Answer.xcframework/Info.plist': list(
        property(
          'AvailableLibraries',
          `<array><dict>${property('BinaryPath', '<string>Answer.framework/Versions/A/Answer</string>')}${property('LibraryIdentifier', '<string>macos</string>')}${property('LibraryPath', '<string>Answer.framework</string>')}${property('SupportedArchitectures', `<array><string>${process.arch === 'arm64' ? 'arm64' : 'x86_64'}</string></array>`)}${property('SupportedPlatform', '<string>macos</string>')}</dict></array>`,
        ) + property('CFBundlePackageType', '<string>XFWK</string>') + property('XCFrameworkFormatVersion', '<string>1.0</string>'),
      ),
      [`${framework}/Versions/A/Headers/Answer.h`]: 'int answer(void);\n',
      [`${framework}/Versions/A/Modules/module.modulemap`]: 'framework module Answer { umbrella header "Answer.h" export * }\n',
      [`${framework}/Versions/A/Resources/Info.plist`]: list(property('CFBundleIdentifier', '<string>com.example.answer</string>') + property('CFBundleExecutable', '<string>Answer</string>')),
      ...app('with-binary', '.package(id: "acme.binary", from: "1.0.0")', '.product(name: "AnswerKit", package: "acme.binary")'),
      'with-binary/Sources/App/main.swift': 'import AnswerKit\nprint("the answer is \\(answer())")\n',
    });
    await Promise.all([symlink('A', join(root, framework, 'Versions/Current')), ...['Answer', 'Headers', 'Modules', 'Resources'].map(name => symlink(`Versions/Current/${name}`, join(root, framework, name)))]);

    const built = await run('clang', ['-dynamiclib', '-mmacosx-version-min=12.0', join(root, 'answer.c'), '-install_name', '@rpath/Answer.framework/Versions/A/Answer', '-o', join(root, framework, 'Versions/A/Answer')], root);
    expect(built.output.trim()).toBe('');

    expect((await publish('binary', 'acme.binary', '1.0.0')).output).toContain('was successfully published');
    expect((await start('with-binary')).output).toContain('the answer is 42');
  });
});
