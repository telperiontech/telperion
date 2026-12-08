import type { DemoCopy } from '../demo-copy';

export const IFRAME_COPY: DemoCopy = {
	title: 'A frame that follows its page',
	code: `<!-- the framing page -->
<iframe [src]="src" tngIframeAutoSize="demo"></iframe>
iframe { height: var(--iframe-height, 0); }

<!-- the framed page -->
<section tngIframeAutoSizeClient="demo">…</section>`,
};
