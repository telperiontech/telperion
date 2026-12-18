import { Code, DataTable, Inline } from '@osw/docs';
import type { ExecutorDoc, ExecutorOption } from '../../model/types';

/** One row: the option's path (marked when required), type, default and description */
function cells(option: ExecutorOption) {
	return [
		<span className="whitespace-nowrap">
			<Code code={option.name} />
			{option.required && <span className="ml-1.5 text-xs font-medium text-secondary-660">required</span>}
		</span>,
		<span className="font-mono text-xs">{option.type}</span>,
		option.default && <Code code={option.default} />,
		<Inline text={option.description} />,
	];
}

/** The options of one executor, generated from its `schema.json` */
export function OptionsTable({ executor }: { executor: ExecutorDoc }) {
	return <DataTable header={['Option', 'Type', 'Default', 'Description']} rows={executor.options.map(cells)} className="mt-4" />;
}
