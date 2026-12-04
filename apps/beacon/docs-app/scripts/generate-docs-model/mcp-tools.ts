import type { McpInput, McpTool } from '../../src/model/types';
import { funcBody, stringLiterals, structBody, type GoPackage } from '../../../../../apps/osw/kit/build/src/docs-model/go-source';
import { scopeNames } from './api-routes';

const JSON_TYPES: Record<string, string> = { string: 'string', int: 'integer', int64: 'integer', bool: 'boolean', '[]string': 'list of strings' };
const INPUT_FIELD = /^\s*\w+\s+(\S+)\s+`json:"(\w+)(,omitempty)?"\s+jsonschema:"([^"]*)"`/;

/** `[]access.Scope{access.Logs, access.Read}` or a variable holding one (`read`) → scope values */
function scopesOf(mcp: GoPackage, expression: string, scopes: Map<string, string>): string[] {
	const list = /^\[\]access\.Scope\{([^}]*)\}$/.exec(expression)?.[1] ?? new RegExp(`^var ${expression} = \\[\\]access\\.Scope\\{([^}]*)\\}`, 'm').exec(mcp.source)?.[1] ?? '';

	return [...list.matchAll(/access\.(\w+)/g)].map(([, name]) => scopes.get(name) ?? name.toLowerCase());
}

/** Fields of a tool's input struct, with those of embedded structs (`startInput` embeds `what`) */
function inputsOf(mcp: GoPackage, name: string): McpInput[] {
	const body = structBody(mcp, name) ?? '';

	return body.split('\n').flatMap((line): McpInput[] => {
		const embedded = /^\s*(\w+)\s*$/.exec(line)?.[1];

		if (embedded) return inputsOf(mcp, embedded);

		const match = INPUT_FIELD.exec(line);

		if (!match) return [];

		const [, goType, key, omitempty, description] = match;

		return [{ name: key, type: JSON_TYPES[goType] ?? 'object', required: !omitempty, description }];
	});
}

/** The `Description:` of an `sdk.Tool` literal, whose string literals may be joined with `+` */
function descriptionOf(body: string): string {
	const start = body.indexOf('Description:');
	const rest = body.slice(start + 'Description:'.length);
	const end = rest.search(/\n\s*(?:\w+:|\})/);

	return start < 0 ? '' : stringLiterals(rest.slice(0, end < 0 ? undefined : end)).join('');
}

/**
 * The MCP tools: `tools` in `internal/mcp/tools.go` lists each tool's `add` function and the
 * scopes a token needs to see it; the function's `sdk.Tool` literal gives name, description
 * and hints, and its handler's input struct the arguments (`jsonschema` descriptions).
 */
export function mcpTools(mcp: GoPackage, access: GoPackage, readmeNames: string[], problems: string[]): McpTool[] {
	const list = /^var tools = \[\]tool\{([\s\S]*?)^\}/m.exec(mcp.source)?.[1] ?? '';
	const scopes = scopeNames(access);

	if (!list) problems.push('internal/mcp: var tools not found');

	const tools = [...list.matchAll(/\{(add\w+), (\w+|\[\]access\.Scope\{[^}]*\})\}/g)].flatMap(([, add, scopeExpression]): McpTool[] => {
		const body = funcBody(mcp, add);
		const name = body && /Name:\s*"(\w+)"/.exec(body)?.[1];

		if (!body || !name) {
			problems.push(`internal/mcp: ${add} has no tool name`);

			return [];
		}

		const input = /handler\(c, func\(ctx context\.Context, c client, (?:_|in) (\w+)\)/.exec(body)?.[1];

		return [
			{
				name,
				description: descriptionOf(body),
				scopes: scopesOf(mcp, scopeExpression, scopes),
				readOnly: /readOnly\(&sdk\.Tool\{/.test(body),
				destructive: /DestructiveHint: boolPtr\(true\)/.test(body),
				inputs: input && input !== 'none' ? inputsOf(mcp, input) : [],
			},
		];
	});
	const names = new Set(tools.map((tool) => tool.name));

	readmeNames.filter((name) => !names.has(name)).forEach((name) => problems.push(`README's MCP table names ${name}, which internal/mcp does not have`));
	tools.filter((tool) => !readmeNames.includes(tool.name)).forEach((tool) => problems.push(`MCP tool ${tool.name} is missing from the README's MCP table`));

	return tools;
}
