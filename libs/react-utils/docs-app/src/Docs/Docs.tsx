import { ApiDocsRoot, createApiDocs, type DocsModel } from '@osw/api';
import generated from '../generated/docs-model.json';
import { BASE_PATH } from './base-path';
import { guides } from './guides';
import { OverviewPage } from './OverviewPage';

const docs = createApiDocs({
	model: generated as DocsModel,
	name: 'react-utils',
	basePath: BASE_PATH,
	libRoot: 'libs/react-utils',
	overview: OverviewPage,
	guides,
	categoryBarrels: true,
});

export default function Docs() {
	return <ApiDocsRoot docs={docs} />;
}
