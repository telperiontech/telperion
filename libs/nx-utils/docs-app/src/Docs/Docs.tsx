import { ApiDocsRoot, createApiDocs } from '@osw/api';
import generated from '../generated/docs-model.json';
import type { NxUtilsModel } from '../model/types';
import { BASE_PATH } from './base-path';
import { guides } from './guides';
import { OverviewPage } from './OverviewPage';

const model = generated as NxUtilsModel;
const docs = createApiDocs({
	model,
	name: 'nx-utils',
	basePath: BASE_PATH,
	libRoot: 'libs/nx-utils',
	overview: OverviewPage,
	guides: guides(model),
});

export default function Docs() {
	return <ApiDocsRoot docs={docs} />;
}
