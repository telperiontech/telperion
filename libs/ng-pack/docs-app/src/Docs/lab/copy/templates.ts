import type { DemoCopy } from '../demo-copy';

export const TEMPLATES_COPY: DemoCopy = {
	title: 'Pipes and directives',
	code: `@for (star of rating() | times; track star) { <span>★</span> }

@for (entry of stock() | entries; track entry.key) { <li>{{ entry.key }} × {{ entry.value }}</li> }
<p *tngUnless="(stock() | keys).length; else inStock">Sold out.</p>

<textarea tngObserveSize #size="tngObserveSize"></textarea>
<code>{{ size.inlineSize() }} × {{ size.blockSize() }}</code>`,
};
