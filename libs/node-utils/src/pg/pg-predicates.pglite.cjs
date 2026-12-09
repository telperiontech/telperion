// A real Postgres (PGlite) for pg-predicates.spec.ts, run in a child process: PGlite loads Node modules with a dynamic
// import(), which Jest's module sandbox only allows behind a Node flag. Answers { text, values } with { rows } or { error }.
const { PGlite } = require('@electric-sql/pglite');

PGlite.create().then(db => {
  process.on('message', ({ text, values }) =>
    db.query(text, values).then(
      ({ rows }) => process.send({ rows }),
      error => process.send({ error: error.message }),
    ),
  );
  process.on('disconnect', () => db.close().then(() => process.exit(0)));
  process.send({ ready: true });
});
