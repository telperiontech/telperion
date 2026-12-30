import { join } from 'node:path';
import * as ts from 'typescript';
import { entryReadme } from './readme';
import { firstParagraph } from './text';
import type { ApiSymbol, EntryApi, Library } from './types';

interface ExportedSymbol extends ApiSymbol {
	/** Declaration behind re-exports: the same symbol reached from several entries is listed once */
	resolved: ts.Symbol;
}

const KINDS: [ts.SymbolFlags, string][] = [
	[ts.SymbolFlags.Class, 'class'],
	[ts.SymbolFlags.Function, 'function'],
	[ts.SymbolFlags.Enum, 'enum'],
	[ts.SymbolFlags.Variable, 'const'],
	[ts.SymbolFlags.Interface, 'interface'],
	[ts.SymbolFlags.TypeAlias, 'type'],
	[ts.SymbolFlags.Module, 'namespace'],
];
const kindOf = (symbol: ts.Symbol) => KINDS.find(([flag]) => symbol.flags & flag)?.[1] ?? 'export';

/** Doc of the first documented declaration: the symbol-level doc of an overloaded function joins every overload's */
function docOf(symbol: ts.Symbol, checker: ts.TypeChecker): string {
	const signatures = (symbol.declarations ?? [])
		.filter(ts.isFunctionDeclaration)
		.map((declaration) => checker.getSignatureFromDeclaration(declaration))
		.map((signature) => (signature ? ts.displayPartsToString(signature.getDocumentationComment(checker)) : ''));

	return signatures.find(Boolean) ?? ts.displayPartsToString(symbol.getDocumentationComment(checker));
}

/** One type-checked program over every entry file, resolving `@telperion/*` imports through the base paths */
export function createCatalogProgram(workspaceRoot: string, options: ts.CompilerOptions, libraries: Library[]): ts.Program {
	return ts.createProgram({
		rootNames: libraries.flatMap((library) => library.entryPoints.map((entry) => join(workspaceRoot, entry.file))),
		options: { ...options, noEmit: true, jsx: ts.JsxEmit.ReactJSX },
	});
}

function exportsOf(program: ts.Program, workspaceRoot: string, file: string): ExportedSymbol[] {
	const checker = program.getTypeChecker();
	const sourceFile = program.getSourceFile(join(workspaceRoot, file).replace(/\\/g, '/'));

	if (!sourceFile) throw new Error(`Entry file is not in the program: ${file}`);

	// A file without imports or exports (an empty barrel) is a script, not a module, and exports nothing
	const moduleSymbol = checker.getSymbolAtLocation(sourceFile);

	// `ɵ` marks an export for the other packages of a library only, as in Angular
	return (moduleSymbol ? checker.getExportsOfModule(moduleSymbol).filter(({ name }) => !name.startsWith('ɵ')) : [])
		.map((symbol) => {
			const resolved = symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol;

			return {
				name: symbol.name,
				kind: kindOf(resolved),
				summary: firstParagraph(docOf(resolved, checker)),
				resolved,
			};
		})
		.sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Public API of a library per entry point. A symbol several entries export (a root barrel
 * re-exporting its subpaths) is listed under the most specific one.
 */
export function libraryApi(program: ts.Program, workspaceRoot: string, library: Library): EntryApi[] {
	const exported = library.entryPoints.map((entry) => ({ entry, symbols: exportsOf(program, workspaceRoot, entry.file) }));
	const owners = new Map(
		exported
			.flatMap(({ entry, symbols }) => symbols.map((symbol) => [symbol.resolved, entry.importPath] as const))
			.sort(([, a], [, b]) => a.length - b.length),
	);

	return exported
		.map(({ entry, symbols }) => ({
			importPath: entry.importPath,
			readme: entryReadme(workspaceRoot, `libs/${library.id}`, entry.file.replace(/\\/g, '/')),
			symbols: symbols
				.filter((symbol) => owners.get(symbol.resolved) === entry.importPath)
				.map(({ name, kind, summary }) => ({ name, kind, summary })),
		}))
		.filter((entry) => entry.symbols.length);
}
