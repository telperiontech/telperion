import { DataTable, Inline } from '@osw/docs';
import { Code } from '@osw/react';
import type { McpTool } from '../../model/types';
import { model } from '../model';
import { Pill } from './Pill';

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

function ToolSection({ tool }: { tool: McpTool }) {
	const id = `tool-${tool.name}`;

	return (
		<section aria-labelledby={id} className="mt-10">
			<h2 id={id} className="flex scroll-mt-20 flex-wrap items-center gap-2">
				<span className="font-mono text-base font-semibold">{tool.name}</span>
				{tool.scopes.map((scope) => <Pill key={scope} tone="secondary" mono>{scope}</Pill>)}
				{tool.readOnly && <Pill>read-only</Pill>}
				{tool.destructive && <Pill tone="primary">destructive</Pill>}
			</h2>
			<p className="mt-2 text-[15px] leading-relaxed text-neutral-660"><Inline text={tool.description} /></p>
			{tool.inputs.length > 0 && (
				<DataTable
					className="mt-4"
					header={['Argument', 'Type', 'Meaning']}
					rows={tool.inputs.map((input) => [
						<span key="name" className="inline-flex flex-wrap items-center gap-2">
							<Code code={input.name} />
							{input.required && <Pill tone="primary">required</Pill>}
						</span>,
						input.type,
						capitalize(input.description),
					])}
				/>
			)}
		</section>
	);
}

/** The MCP server's tools: the scopes a token needs to see each, its hints and its arguments, from `internal/mcp` */
export function McpReference() {
	return (
		<>
			{model.mcp.map((tool) => <ToolSection key={tool.name} tool={tool} />)}
		</>
	);
}
