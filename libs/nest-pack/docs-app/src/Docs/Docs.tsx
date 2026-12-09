import { ApiDocsRoot, createApiDocs, type DocsModel } from '@osw/api';
import generated from '../generated/docs-model.json';
import { BASE_PATH } from './base-path';
import { guides } from './guides';
import { OverviewPage } from './OverviewPage';

const docs = createApiDocs({
	model: generated as DocsModel,
	name: 'nest-pack',
	basePath: BASE_PATH,
	libRoot: 'libs/nest-pack',
	overview: OverviewPage,
	categoryBarrels: true,
	guides,
});

export default function Docs() {
	return <ApiDocsRoot docs={docs} />;
}
