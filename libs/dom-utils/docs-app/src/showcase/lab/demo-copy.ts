import type { DemoName } from '../../demos';

/** What the docs page shows above a demo's frames: its title, and the gist of the code they run */
export interface DemoCopy {
	title: string;
	code: string;
	/** The frame labels: a demo of changes between instances opens two */
	frames: readonly string[];
}

export const DEMO_COPY: Record<DemoName, DemoCopy> = {
	'indexed-db': {
		title: 'A chunk cache, open in two frames',
		frames: ['A', 'B'],
		code: `const db = new IndexedDb<ChunkDb>('dom-utils-demo', {
  migrations: [
    m => m.createStore('chunks', { keyPath: ['contentId', 'index'] }),
    m => m.store('chunks').createIndex('bySize', 'size'),
  ], // version 2
  durability: 'relaxed',
});
const chunks = db.store('chunks');

await chunks.put({ contentId: 'video-1', index: 0, size, data: blob });
await chunks.putAll(fourChunks);                      // one transaction
await chunks.delete(KeyRange.prefix(['video-1']));    // every chunk of one content

for await (const chunk of chunks.values({ batchSize: 2, signal })) list.push(chunk);
for await (const change of db.changes({ signal })) log(change); // the other frame's commits
db.outdated.then(showReloadNotice);                   // a newer version opened the database`,
	},
	storage: {
		title: 'Quota, usage and persistence of the lab origin',
		frames: [''],
		code: `for await (const usage of storageUsages({ interval: 2000, signal })) {
  render(usage); // { usage, quota, free, percent }; ends at once without the API
}

const persisted = await storagePersisted(); // true, false or null, never prompts
const persistent = await persistStorage();  // may prompt in Firefox`,
	},
};
