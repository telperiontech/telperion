import type { ScenarioCall, ScenarioName } from '../../scenarios';

interface ScenarioCopy {
	stub: string;
	/** What happens, in a few words */
	outcome: string;
	argument: { label: string; type: 'text' | 'number'; initial: string | number };
}

const COPY: Record<ScenarioName, ScenarioCopy> = {
	echo: {
		stub: "@Request('echo', { single: true })",
		outcome: 'The host answers once; the Promise resolves.',
		argument: { label: 'Text', type: 'text', initial: 'Hello' },
	},
	countdown: {
		stub: "@Request('countdown')",
		outcome: 'The host streams a value every 400 ms, then completes.',
		argument: { label: 'From', type: 'number', initial: 3 },
	},
	fail: {
		stub: "@Request('fail', { single: true })",
		outcome: 'The host answers with an error; the Promise rejects.',
		argument: { label: 'Reason', type: 'text', initial: 'Out of coffee' },
	},
	silent: {
		stub: "@Request('silent', { single: true })",
		outcome: 'The host completes without a value: EmptyError.',
		argument: { label: 'Note', type: 'text', initial: 'anyone?' },
	},
};

interface ScenarioFormProps {
	name: ScenarioName;
	/** Called with the submitted call; the form keeps its own input */
	onSend: (call: ScenarioCall) => void;
}

/** One request of a demo: its stub, an argument and a send button */
export function ScenarioForm({ name, onSend }: ScenarioFormProps) {
	const { stub, outcome, argument } = COPY[name];

	return (
		<form
			className="flex flex-wrap items-end gap-3 py-3"
			onSubmit={(event) => {
				event.preventDefault();
				onSend({ name, argument: String(new FormData(event.currentTarget).get('argument') ?? '') });
			}}
		>
			<div className="min-w-48 flex-1">
				<p className="font-mono text-xs text-secondary-660">{stub}</p>
				<p className="mt-0.5 text-xs text-neutral-550">{outcome}</p>
			</div>
			<label className="text-xs text-neutral-660">
				<span className="block">{argument.label}</span>
				<input
					name="argument"
					type={argument.type}
					defaultValue={argument.initial}
					min={argument.type === 'number' ? 0 : undefined}
					max={argument.type === 'number' ? 9 : undefined}
					required
					className="mt-1 w-32 rounded-md border border-neutral-40 bg-white px-2 py-1 font-mono text-xs text-neutral-900 focus:border-secondary-240 focus:outline-none"
				/>
			</label>
			<button
				type="submit"
				className="rounded-md bg-primary-550 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-primary-600"
			>
				Send {name}
			</button>
		</form>
	);
}
