import type { Type } from '@angular/core';
import type { LabPage } from '../../demos';
import { FetchDemo } from './fetch-demo';
import { FormsDemo } from './forms-demo';
import { HttpDemo } from './http-demo';
import { FramedPage, IframeDemo } from './iframe-demo';
import { MediaDemo } from './media-demo';
import { SseDemo } from './sse-demo';
import { StorageDemo } from './storage-demo';
import { TemplatesDemo } from './templates-demo';

/** The component of each lab page */
export const DEMOS: Record<LabPage, Type<unknown>> = {
	storage: StorageDemo,
	fetch: FetchDemo,
	http: HttpDemo,
	sse: SseDemo,
	forms: FormsDemo,
	templates: TemplatesDemo,
	media: MediaDemo,
	iframe: IframeDemo,
	framed: FramedPage,
};
