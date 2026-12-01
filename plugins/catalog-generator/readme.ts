import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { oneLine } from './text';

const isProse = (paragraph: string) => !!paragraph && !/^(#|\[!\[|!\[|```|<)/.test(paragraph);

/** First prose paragraph of a library README (after the title and badges), or '' */
export function readmeSummary(workspaceRoot: string, libDir: string): string {
	const path = join(workspaceRoot, libDir, 'README.md');

	if (!existsSync(path)) return '';

	return oneLine(
		readFileSync(path, 'utf8')
			.split(/\r?\n\s*\r?\n/)
			.map((paragraph) => paragraph.trim())
			.find(isProse) ?? '',
	);
}
