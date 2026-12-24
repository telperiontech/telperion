// Reads what image/bin/export-build sends. The folder it reads belongs to the app, so names, sizes and contents are
// whatever code in the app wants them to be.

import { DevError } from './errors.mjs';

const MAX_LINE = 16 * 1024;
export const MAX_FILES = 20_000;
export const MAX_BYTES = 256 * 1024 * 1024;

/**
 * @param stream chunks of bytes
 * @yields {{ path: string, content: Buffer | null }[]} the entries of one build; `null` for what is not a regular file.
 * The paths are not checked here (export-files.mjs).
 */
export async function* readBuilds(stream, { maxFiles = MAX_FILES, maxBytes = MAX_BYTES } = {}) {
	const chunks = stream[Symbol.asyncIterator]();
	let buffer = Buffer.alloc(0);
	const more = async () => {
		const { value, done } = await chunks.next();
		return done ? null : value;
	};
	const line = async () => {
		let end;
		while ((end = buffer.indexOf(10)) < 0) {
			const chunk = buffer.length <= MAX_LINE ? await more() : undefined;
			if (chunk === null && !buffer.length) {
				return null;
			}
			if (!chunk) {
				throw new DevError('the export stream is broken');
			}
			buffer = Buffer.concat([buffer, chunk]);
		}
		const text = buffer.subarray(0, end).toString();
		buffer = buffer.subarray(end + 1);
		return text;
	};
	const bytes = async (size) => {
		const parts = [buffer];
		for (let length = buffer.length; length < size;) {
			const chunk = await more();
			if (!chunk) {
				throw new DevError('the export stream ended inside a file');
			}
			parts.push(chunk);
			length += chunk.length;
		}
		const all = Buffer.concat(parts);
		buffer = all.subarray(size);
		return all.subarray(0, size);
	};

	let entries = [];
	let total = 0;
	for (let text = await line(); text !== null; text = await line()) {
		let entry;
		try {
			entry = JSON.parse(text);
		} catch {
			throw new DevError('the export stream is broken');
		}
		if (entry?.type === 'end') {
			yield entries;
			entries = [];
			total = 0;
			continue;
		}
		const isFile = entry?.type === 'file';
		if (typeof entry?.path !== 'string' || (isFile && !(Number.isSafeInteger(entry.size) && entry.size >= 0))) {
			throw new DevError('the export stream is broken');
		}
		total += isFile ? entry.size : 0;
		if (entries.length >= maxFiles || total > maxBytes) {
			throw new DevError(`the build has more than ${maxFiles} files or ${Math.round(maxBytes / 1024 / 1024)} MB`);
		}
		entries.push({ path: entry.path, content: isFile ? await bytes(entry.size) : null });
	}
}
