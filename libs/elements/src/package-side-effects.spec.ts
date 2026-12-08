import { readdirSync, readFileSync } from "node:fs";
import { join, posix } from "node:path";
import ts from "typescript";

/**
 * Bundlers (esbuild, Rollup, the Angular application builder) drop every
 * module of this package that is not listed in the published `sideEffects`
 * when none of its exports are used — even when it is imported only for its
 * side effects (`import "./thesvg-sprite"`). A module that registers
 * something at load time (`customElements.define`, `@customElement`,
 * `IconSets.define`, a global listener, …) must therefore be on that list,
 * or the registration silently disappears from production builds.
 */
describe("published sideEffects", () => {
  const libRoot = join(__dirname, "..");
  const srcRoot = __dirname;
  const sideEffects: string[] = JSON.parse(readFileSync(join(libRoot, "project.json"), "utf8"))
    .targets["publish/prepare/fill-package-json"].options.sideEffects;
  const sources = (readdirSync(srcRoot, { recursive: true }) as string[])
    .map(file => file.replace(/\\/g, "/"))
    .filter(file => file.endsWith(".ts") && !/\.(spec|stories|d)\.ts$/.test(file))
    .map(file => ({
      file,
      ast: ts.createSourceFile(file, readFileSync(join(srcRoot, file), "utf8"), ts.ScriptTarget.Latest, true),
    }));
  /** Statements that run code with an observable effect when the module is evaluated. */
  const runsAtLoad = (statement: ts.Statement) =>
    ts.isExpressionStatement(statement) ||
    ts.isIfStatement(statement) ||
    (ts.isClassDeclaration(statement) && (ts.getDecorators(statement)?.length ?? 0) > 0);
  /** Modules imported only for their side effects (`import "./x"`). */
  const bareImportTargets = sources.flatMap(({ file, ast }) =>
    ast.statements
      .filter(ts.isImportDeclaration)
      .filter(statement => !statement.importClause && ts.isStringLiteral(statement.moduleSpecifier))
      .map(statement => (statement.moduleSpecifier as ts.StringLiteral).text)
      .filter(specifier => specifier.startsWith("."))
      .map(specifier => posix.join(posix.dirname(file), specifier).replace(/(\.js)?$/, ".ts")),
  );
  const sideEffectful = sources
    .filter(({ file, ast }) => ast.statements.some(runsAtLoad) || bareImportTargets.includes(file))
    .map(({ file }) => file.replace(/\.ts$/, ""));
  /** esbuild/webpack semantics: a pattern without a `/` matches the file name in any folder. */
  const isListed = (output: string) =>
    sideEffects.some(pattern => posix.matchesGlob(output, pattern.includes("/") ? pattern : `**/${pattern}`));

  it("finds the modules that register at load time", () => {
    expect(sideEffectful).toEqual(
      expect.arrayContaining(["icon/thesvg-sprite", "icon/simple-icons-sprite", "icon/icon-element", "code/code-cdn-element", "code/code-core-element"]),
    );
  });

  it.each(["js", "cjs"])("lists every such module's .%s output", extension => {
    expect(sideEffectful.map(module => `${module}.${extension}`).filter(output => !isListed(output))).toEqual([]);
  });
});
