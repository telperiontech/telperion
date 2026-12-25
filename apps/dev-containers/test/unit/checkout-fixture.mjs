import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

/** Writes files into a folder; objects as JSON */
export const write = (root, files) => Object.entries(files).forEach(([path, content]) => {
	mkdirSync(dirname(join(root, path)), { recursive: true });
	writeFileSync(join(root, path), typeof content === 'string' ? content : JSON.stringify(content));
});

/** A new folder with these files */
export function folder(files) {
	const root = mkdtempSync(join(tmpdir(), 'checkout-'));
	write(root, files);
	return root;
}
