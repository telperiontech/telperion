import { ApiDocsRoot, createApiDocs, type DocsModel } from '@osw/api';
import generated from '../generated/docs-model.json';
import { BASE_PATH } from './base-path';
import { guides } from './guides';
import { OverviewPage } from './OverviewPage';

// No category barrels: each category is an entry point, and its import path is the only one
const docs = createApiDocs({
	model: generated as DocsModel,
	name: 'ng-pack',
	basePath: BASE_PATH,
	libRoot: 'libs/ng-pack',
	overview: OverviewPage,
	guides,
});

export default function Docs() {
	return <ApiDocsRoot docs={docs} />;
}
