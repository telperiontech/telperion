import { Fragment, type ReactNode } from 'react';
import { Code, ExternalLink } from '@osw/react';
import { INLINE_TOKEN, LINK_TOKEN } from './inline-tokens';

function renderToken(token: string, key: number): ReactNode {
	if (token.startsWith('`')) {
		return <Code key={key} code={token.slice(1, -1)} />;
	}

	if (token.startsWith('**') || token.startsWith('__')) {
		return <strong key={key} className="font-semibold text-neutral-900">{token.slice(2, -2)}</strong>;
	}

	const [, label, href] = token.match(LINK_TOKEN) ?? [];
	const linkClass = 'font-medium text-secondary-660 hover:underline';

	// Paths on this site (`/frp-gate/metrics`, `#anchor`) stay in the tab and go through the shell's router
	if (href.startsWith('/') || href.startsWith('#')) {
		return <a key={key} href={href} className={linkClass}><Inline text={label} /></a>;
	}

	return (
		<ExternalLink key={key} href={href} className={linkClass}>
			<Inline text={label} />
		</ExternalLink>
	);
}

/** Inline markdown: code spans, bold and links, whose label is inline markdown too (``[`name`](url)``) */
export function Inline({ text }: { text: string }) {
	return (
		<>
			{text.split(INLINE_TOKEN).map((part, index) =>
				index % 2 ? renderToken(part, index) : <Fragment key={index}>{part}</Fragment>,
			)}
		</>
	);
}
