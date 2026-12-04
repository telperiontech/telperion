import { DataTable, Inline, Markdown } from '@osw/docs';
import { Code } from '@osw/react';
import { configId } from '../../model/ids';
import type { ConfigField, ConfigType } from '../../model/types';
import { model } from '../model';
import { pagePath } from '../routing';
import { Pill } from './Pill';

/**
 * A field's type; one that holds a mapping links to the section that lists its keys. The link
 * names this page: the shell's `<base href="/">` resolves a bare `#id` against the site root.
 */
function FieldType({ field }: { field: ConfigField }) {
	if (field.nested === undefined) return <>{field.type}</>;

	return (
		<a href={`${pagePath('config-keys')}#${configId(field.nested)}`} className="text-secondary-660 hover:underline">
			{field.type}
		</a>
	);
}

function ConfigSection({ type }: { type: ConfigType }) {
	const id = configId(type.path);

	return (
		<section aria-labelledby={id} className="mt-10">
			<h2 id={id} className="scroll-mt-20 text-lg font-semibold tracking-tight">
				{type.path ? <Code code={type.path} /> : 'Top level'}
			</h2>
			<Markdown source={type.description} />
			<DataTable
				className="mt-4"
				header={['Key', 'Type', 'Note']}
				rows={type.fields.map((field) => [
					<span key="key" className="inline-flex flex-wrap items-center gap-2">
						<Code code={field.key} />
						{field.required && <Pill tone="primary">required</Pill>}
					</span>,
					<FieldType key="type" field={field} />,
					<Inline key="note" text={field.description} />,
				])}
			/>
		</section>
	);
}

/** The config file, top level first: the structs of `internal/declare` */
export function ConfigFileReference() {
	return (
		<>
			{model.configFile.map((type) => <ConfigSection key={type.name} type={type} />)}
		</>
	);
}
