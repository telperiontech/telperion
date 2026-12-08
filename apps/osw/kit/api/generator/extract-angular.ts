import * as ts from 'typescript';
import type { BindingKind, DocsAngular, DocsBinding } from '../src/model/types';
import { leadingJsDoc, parseJsDoc } from './parse-jsdoc';

/** A binding read from a class property: its kind, public name and whether a template must set it */
interface BindingShape {
	kind: BindingKind;
	alias?: string;
	required: boolean;
}

/**
 * Angular metadata of a component, directive or pipe class: what a template writes to use it.
 * Reads the class decorator, the signal-based bindings (`input()`, `model()`, `output()`,
 * `outputFromObservable()`) and the decorator-based ones (`@Input()`, `@Output()`).
 */
export class AngularMetadata {
	static readonly #kinds: Record<string, DocsAngular['kind']> = { Component: 'component', Directive: 'directive', Pipe: 'pipe' };

	/** Binding functions by their callee text */
	static readonly #functions: Record<string, Omit<BindingShape, 'alias'>> = {
		input: { kind: 'input', required: false },
		'input.required': { kind: 'input', required: true },
		model: { kind: 'model', required: false },
		'model.required': { kind: 'model', required: true },
		output: { kind: 'output', required: false },
		outputFromObservable: { kind: 'output', required: false },
	};

	static readonly #decorators: Record<string, BindingKind> = { Input: 'input', Output: 'output' };

	/** `{ angular }` for a component, directive or pipe class, nothing otherwise (spread into a declaration) */
	static shape(node: ts.ClassDeclaration, checker: ts.TypeChecker): { angular?: DocsAngular } {
		const angular = AngularMetadata.of(node, checker);

		return angular ? { angular } : {};
	}

	/** The class's metadata, or nothing when it is not a component, directive or pipe */
	static of(node: ts.ClassDeclaration, checker: ts.TypeChecker): DocsAngular | undefined {
		const decorator = AngularMetadata.#calls(node).find((call) => call.expression.getText() in AngularMetadata.#kinds);

		if (!decorator) return undefined;

		const kind = AngularMetadata.#kinds[decorator.expression.getText()];
		const options = AngularMetadata.#objectArgument(decorator);
		const selector = AngularMetadata.#stringProperty(options, kind === 'pipe' ? 'name' : 'selector') ?? '';
		const exportAs = AngularMetadata.#stringProperty(options, 'exportAs');

		return {
			kind,
			selector,
			...(exportAs ? { exportAs } : {}),
			bindings: node.members.filter(ts.isPropertyDeclaration).flatMap((property) => AngularMetadata.#binding(property, checker)),
		};
	}

	static #binding(property: ts.PropertyDeclaration, checker: ts.TypeChecker): DocsBinding[] {
		const shape = AngularMetadata.#signalShape(property) ?? AngularMetadata.#decoratorShape(property);

		if (!shape || ts.isPrivateIdentifier(property.name)) return [];

		const name = property.name.getText();

		return [
			{
				name: shape.alias ?? name,
				property: name,
				kind: shape.kind,
				required: shape.required,
				type: AngularMetadata.#valueType(property, checker),
				summary: parseJsDoc(leadingJsDoc(property)).summary,
			},
		];
	}

	/** `input<T>(…)`, `input.required<T>(…)`, `model(…)`, `output(…)`, `outputFromObservable(…)` */
	static #signalShape(property: ts.PropertyDeclaration): BindingShape | undefined {
		const call = property.initializer && ts.isCallExpression(property.initializer) ? property.initializer : undefined;
		const shape = call && AngularMetadata.#functions[call.expression.getText()];

		return shape && { ...shape, ...AngularMetadata.#alias(call.arguments) };
	}

	/** `@Input()`, `@Input('alias')`, `@Input({ alias, required })`, `@Output()` */
	static #decoratorShape(property: ts.PropertyDeclaration): BindingShape | undefined {
		const call = AngularMetadata.#calls(property).find((candidate) => candidate.expression.getText() in AngularMetadata.#decorators);

		if (!call) return undefined;

		const [first] = call.arguments;
		const options = AngularMetadata.#objectArgument(call);

		return {
			kind: AngularMetadata.#decorators[call.expression.getText()],
			required: options?.properties.some((property) => property.name?.getText() === 'required' && ts.isPropertyAssignment(property) && property.initializer.kind === ts.SyntaxKind.TrueKeyword) ?? false,
			...(first && ts.isStringLiteral(first) ? { alias: first.text } : AngularMetadata.#alias(call.arguments)),
		};
	}

	/** `{ alias: '…' }` from whichever argument holds the options */
	static #alias(args: ts.NodeArray<ts.Expression>): { alias?: string } {
		const alias = args
			.filter(ts.isObjectLiteralExpression)
			.map((options) => AngularMetadata.#stringProperty(options, 'alias'))
			.find(Boolean);

		return alias ? { alias } : {};
	}

	/** The type a template binds: `T` of `InputSignal<T>`, `ModelSignal<T>`, `OutputRef<T>`, `EventEmitter<T>`, … */
	static #valueType(property: ts.PropertyDeclaration, checker: ts.TypeChecker): string {
		const type = checker.getTypeAtLocation(property.name);
		const reference = (type as ts.ObjectType).objectFlags & ts.ObjectFlags.Reference ? checker.getTypeArguments(type as ts.TypeReference) : [];
		const value = reference[0] ?? type.aliasTypeArguments?.[0] ?? type;

		return checker.typeToString(value, property, ts.TypeFormatFlags.NoTruncation | ts.TypeFormatFlags.UseAliasDefinedOutsideCurrentScope);
	}

	static #calls(node: ts.HasDecorators): ts.CallExpression[] {
		return (ts.getDecorators(node) ?? []).map((decorator) => decorator.expression).filter(ts.isCallExpression);
	}

	static #objectArgument(call: ts.CallExpression): ts.ObjectLiteralExpression | undefined {
		return call.arguments.find(ts.isObjectLiteralExpression);
	}

	static #stringProperty(options: ts.ObjectLiteralExpression | undefined, name: string): string | undefined {
		const property = options?.properties.find((candidate): candidate is ts.PropertyAssignment => ts.isPropertyAssignment(candidate) && candidate.name.getText() === name);

		return property && ts.isStringLiteralLike(property.initializer) ? property.initializer.text : undefined;
	}
}
