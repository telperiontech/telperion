import * as ts from 'typescript';
import type { DeclarationKind, DocsAngular, DocsDeclaration, DocsMember } from '../src/model/types';
import { AngularMetadata } from './extract-angular';
import { extractMembers } from './extract-members';
import { leadingJsDoc, parseJsDoc } from './parse-jsdoc';
import { printClass, printFunctions, printTypeLike, printVariable } from './print-declaration';

interface RawDeclaration {
	name: string;
	kind: DeclarationKind;
	/** `export default`: imported without braces */
	defaultExport?: true;
	/** Nodes whose leading comments may hold the doc, in source order */
	docNodes: ts.Node[];
	signatures: string[];
	members?: DocsMember[];
	angular?: DocsAngular;
}

const hasModifier = (node: ts.Statement, kind: ts.SyntaxKind) =>
	!!(ts.canHaveModifiers(node) && ts.getModifiers(node)?.some((modifier) => modifier.kind === kind));

function isExported(node: ts.Statement): boolean {
	return hasModifier(node, ts.SyntaxKind.ExportKeyword);
}

/** `{ defaultExport: true }` for an `export default` declaration, nothing otherwise */
const exportShape = (node: ts.Statement) => (hasModifier(node, ts.SyntaxKind.DefaultKeyword) ? { defaultExport: true as const } : {});

function collect(sourceFile: ts.SourceFile, checker: ts.TypeChecker): RawDeclaration[] {
	const functions = new Map<string, ts.FunctionDeclaration[]>();
	const declarations: RawDeclaration[] = [];

	for (const statement of sourceFile.statements.filter(isExported)) {
		if (ts.isFunctionDeclaration(statement) && statement.name) {
			const name = statement.name.text;

			if (!functions.has(name)) {
				functions.set(name, []);
				declarations.push({ name, kind: 'function', docNodes: [], signatures: [], ...exportShape(statement) });
			}
			functions.get(name)!.push(statement);
		} else if (ts.isClassDeclaration(statement) && statement.name) {
			declarations.push({
				name: statement.name.text,
				kind: 'class',
				docNodes: [statement],
				signatures: [printClass(statement, checker)],
				members: extractMembers(statement, checker),
				...exportShape(statement),
				...AngularMetadata.shape(statement, checker),
			});
		} else if (ts.isVariableStatement(statement)) {
			for (const declaration of statement.declarationList.declarations) {
				declarations.push({ name: declaration.name.getText(), kind: 'variable', docNodes: [statement], signatures: [printVariable(declaration, checker)] });
			}
		} else if (ts.isTypeAliasDeclaration(statement) || ts.isInterfaceDeclaration(statement) || ts.isEnumDeclaration(statement)) {
			const kind = ts.isTypeAliasDeclaration(statement) ? 'type' : ts.isInterfaceDeclaration(statement) ? 'interface' : 'enum';
			declarations.push({ name: statement.name.text, kind, docNodes: [statement], signatures: [printTypeLike(statement)] });
		}
	}

	for (const declaration of declarations) {
		const nodes = functions.get(declaration.name);

		if (declaration.kind === 'function' && nodes) {
			declaration.docNodes = nodes;
			declaration.signatures = printFunctions(nodes);
		}
	}

	return declarations;
}

function toDocsDeclaration({ name, kind, defaultExport, docNodes, signatures, members, angular }: RawDeclaration): DocsDeclaration {
	const raw = docNodes.map(leadingJsDoc).find(Boolean);
	const { title, ...doc } = parseJsDoc(raw);

	return { name, kind, title: title ?? name, signatures, ...doc, ...(members?.length ? { members } : {}), ...(defaultExport ? { defaultExport } : {}), ...(angular ? { angular } : {}) };
}

/** Every exported declaration of a module, documented */
export function extractDeclarations(sourceFile: ts.SourceFile, checker: ts.TypeChecker): DocsDeclaration[] {
	return collect(sourceFile, checker).map(toDocsDeclaration);
}

/** `smart-map` → `smartMap`; a role suffix is dropped first: `partial-some.type` → `partialSome` */
const camelCase = (fileName: string) => fileName.replace(/\.[\w-]+$/, '').replace(/-(\w)/g, (_, char: string) => char.toUpperCase());

/** The declaration a module is named after (`smart-map` → `SmartMap`), else its first function or class */
export function pickPrimary(declarations: DocsDeclaration[], baseName: string, configured?: string): DocsDeclaration | undefined {
	const expected = configured ?? camelCase(baseName);

	return (
		declarations.find((declaration) => declaration.name === expected) ??
		declarations.find((declaration) => declaration.name.toLowerCase() === expected.toLowerCase()) ??
		declarations.find((declaration) => declaration.kind === 'function' || declaration.kind === 'class') ??
		declarations[0]
	);
}
