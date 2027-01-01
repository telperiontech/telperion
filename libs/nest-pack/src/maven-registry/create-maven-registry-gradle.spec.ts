import { execFile } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { FilesystemArtifactStorage } from './filesystem-artifact-storage';
import { Customers, MavenFixture, PUBLISH_TOKEN } from '../../testing/maven-registry/maven-fixture';

/**
 * A real Gradle publishes a library and resolves it in another project. Needs `GRADLE_BIN`, the `gradle` to run (and
 * a JDK, as `JAVA_HOME` or on the PATH); CI sets it, and without it these tests are skipped.
 */
const GRADLE = process.env['GRADLE_BIN'];

/** What Gradle did */
interface Build {
  succeeded: boolean;
  output: string;
}

describe.skipIf(!GRADLE)('createMavenRegistry with Gradle', () => {
  let root: string;
  let maven: MavenFixture;
  const write = (files: Record<string, string>) =>
    Promise.all(Object.entries(files).map(([path, content]) => mkdir(dirname(join(root, path)), { recursive: true }).then(() => writeFile(join(root, path), content))));
  const gradle = (project: string, tasks: readonly string[], token: string) =>
    new Promise<Build>(resolve => {
      execFile(
        GRADLE ?? '',
        // A home per project: nothing is resolved from the cache of another
        [...tasks, '--no-daemon', '--console=plain', '--project-dir', join(root, project), '--gradle-user-home', join(root, `${project}-home`), `-Ptoken=${token}`],
        { maxBuffer: 64 * 1024 * 1024 },
        (error, stdout, stderr) => resolve({ succeeded: !error, output: `${stdout}\n${stderr}` }),
      );
    });
  const repository = () => `
    repositories {
      maven {
        url = uri("http://127.0.0.1:${maven.port}/maven/")
        isAllowInsecureProtocol = true
        ${/* As customers write it */ ''}
        credentials {
          username = "token"
          password = providers.gradleProperty("token").get()
        }
      }
    }`;
  /** A library with an `api` and an `implementation` dependency, which only the module metadata and the POM tell apart */
  const library = (name: string, version: string, body = '', dependencies = '') => ({
    [`${name}/settings.gradle.kts`]: `rootProject.name = "${name}"`,
    [`${name}/build.gradle.kts`]: `
      plugins { \`java-library\`; \`maven-publish\` }
      group = "com.acme"
      version = "${version}"
      java { withSourcesJar() }
      ${repository()}
      dependencies { ${dependencies} }
      publishing {
        ${repository()}
        publications { create<MavenPublication>("release") { from(components["java"]) } }
      }`,
    [`${name}/src/main/java/com/acme/${name}/Greeting.java`]: `package com.acme.${name}; public class Greeting { public static String text() { return "${name} ${version}${body}"; } }`,
  });
  const consumer = (project: string, dependency: string) => ({
    [`${project}/settings.gradle.kts`]: `rootProject.name = "${project}"`,
    [`${project}/build.gradle.kts`]: `
      plugins { application }
      ${repository()}
      dependencies { implementation("${dependency}") }
      application { mainClass = "Main" }
      // Variants are in the module metadata only: this finds the sources through it
      val sources = configurations.create("sources") {
        attributes { attribute(DocsType.DOCS_TYPE_ATTRIBUTE, objects.named(DocsType.SOURCES)); attribute(Category.CATEGORY_ATTRIBUTE, objects.named(Category.DOCUMENTATION)) }
        isTransitive = false
      }
      dependencies { sources("${dependency}") }
      tasks.register("files") {
        val files = configurations.runtimeClasspath.get().incoming.files + sources.incoming.files
        doLast { files.forEach { println("resolved " + it.name) } }
      }`,
    [`${project}/src/main/java/Main.java`]: 'public class Main { public static void main(String[] args) { System.out.println(com.acme.sdk.Greeting.text() + ", " + com.acme.core.Greeting.text()); } }',
  });

  beforeAll(async () => {
    root = await mkdtemp(join(tmpdir(), 'maven-gradle-'));

    const customers = new Customers();
    customers.artifacts = new FilesystemArtifactStorage(join(root, 'storage'));
    maven = await MavenFixture.start({ url: () => 'http://127.0.0.1/maven/', canRead: ({ id }, name) => id === 'a' && ['com.acme:sdk', 'com.acme:core'].includes(name) }, customers);

    await write({
      ...library('core', '1.0.0'),
      ...library('sdk', '1.2.3', '', 'api("com.acme:core:1.0.0")'),
      ...consumer('app', 'com.acme:sdk:1.2.3'),
      ...consumer('newest', 'com.acme:sdk:1.+'),
      ...consumer('stranger', 'com.acme:sdk:1.2.3'),
      ...consumer('anonymous', 'com.acme:sdk:1.2.3'),
    });
  });

  afterAll(async () => {
    await maven.close();
    await rm(root, { recursive: true, force: true, maxRetries: 5 });
  });

  it('publishes libraries with module metadata', { timeout: 300_000 }, async () => {
    const core = await gradle('core', ['publish'], PUBLISH_TOKEN);
    expect(core.output).toContain('BUILD SUCCESSFUL');

    const sdk = await gradle('sdk', ['publish'], PUBLISH_TOKEN);
    expect(sdk.output).toContain('BUILD SUCCESSFUL');
    expect(sdk.output).not.toContain('Cannot upload checksum');

    const published = await maven.customers.store.version('com.acme:sdk', '1.2.3');
    expect(published?.files.map(({ name }) => name)).toEqual(['sdk-1.2.3-sources.jar', 'sdk-1.2.3.jar', 'sdk-1.2.3.module', 'sdk-1.2.3.pom']);
  });

  it('takes the same publish again, and refuses a change of it', { timeout: 300_000 }, async () => {
    expect((await gradle('sdk', ['publish'], PUBLISH_TOKEN)).output).toContain('BUILD SUCCESSFUL');

    await cp(join(root, 'sdk'), join(root, 'changed'), { recursive: true });
    await write({ 'changed/src/main/java/com/acme/sdk/Greeting.java': 'package com.acme.sdk; public class Greeting { public static String text() { return "changed"; } }' });

    const changed = await gradle('changed', ['publish'], PUBLISH_TOKEN);

    expect(changed.succeeded).toBe(false);
    expect(changed.output).toContain('com.acme:sdk:1.2.3 is published and never changes');
  });

  it('resolves the library in another project, by version and by range', { timeout: 300_000 }, async () => {
    const [app, newest] = await Promise.all([gradle('app', ['files', 'run'], 'token-a'), gradle('newest', ['run'], 'token-a')]);

    expect(app.output).toContain('sdk 1.2.3, core 1.0.0');
    ['sdk-1.2.3.jar', 'core-1.0.0.jar', 'sdk-1.2.3-sources.jar'].forEach(file => expect(app.output).toContain(`resolved ${file}`));
    expect(newest.output).toContain('sdk 1.2.3, core 1.0.0');
    expect(maven.customers.downloads).toContainEqual(expect.objectContaining({ name: 'com.acme:sdk', version: '1.2.3', file: 'sdk-1.2.3.jar', userAgent: expect.stringContaining('Gradle/') }));
  });

  it('refuses it without a valid token, and does not find it with one that may not see it', { timeout: 300_000 }, async () => {
    const [anonymous, stranger] = await Promise.all([gradle('anonymous', ['run'], 'guess'), gradle('stranger', ['run'], 'token-b')]);

    expect(anonymous.succeeded).toBe(false);
    expect(anonymous.output).toContain('Received status code 401 from server: Invalid, revoked or expired token');
    expect(stranger.succeeded).toBe(false);
    expect(stranger.output).toContain('Could not find com.acme:sdk:1.2.3');
  });

  it('does not publish with the token of a reader, nor a snapshot', { timeout: 300_000 }, async () => {
    const build = join(root, 'core/build.gradle.kts');
    const reader = await gradle('core', ['publish'], 'token-a');
    await writeFile(build, (await readFile(build, 'utf8')).replace('1.0.0', '1.1.0-SNAPSHOT'));

    const snapshot = await gradle('core', ['publish'], PUBLISH_TOKEN);

    expect(reader.succeeded).toBe(false);
    expect(reader.output).toContain('This token cannot publish packages');
    expect(snapshot.succeeded).toBe(false);
    expect(snapshot.output).toContain('Snapshots cannot be published here');
    expect((await maven.customers.store.versions('com.acme:core')).map(({ version }) => version)).toEqual(['1.0.0']);
  });
});
