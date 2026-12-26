// A TestDatabase for test-database.spec.ts, run in a child process: PGlite loads Node modules with a dynamic import(),
// which Jest's module sandbox only allows behind a Node flag. Sends { url, poolSize, concurrent }, stops on any message.
require('@swc-node/register');
const { TestDatabase } = require('./test-database.ts');

TestDatabase.start({ external: process.argv[2] }).then(database => {
  process.once('message', () => database.stop().then(() => process.exit(0)));
  process.send({ url: database.url, poolSize: database.poolSize, concurrent: database.concurrent });
});
