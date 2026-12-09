import type { ApiGuide } from '@osw/api';
import { GUIDE_CATALOG, type GuideId } from './catalog';
import access from './content/access.md';
import bearerToken from './content/bearer-token.md';
import claimBinding from './content/claim-binding.md';
import dtos from './content/dtos.md';
import host from './content/host.md';
import jwtAuth from './content/jwt-auth.md';
import serviceBootstrap from './content/service-bootstrap.md';
import serviceCli from './content/service-cli.md';
import signingKeys from './content/signing-keys.md';
import spa from './content/spa.md';
import { GuideArticle } from './GuideArticle';

/** Each guide's markdown */
const CONTENT: Record<GuideId, string> = {
	'jwt-auth': jwtAuth,
	'bearer-token': bearerToken,
	'claim-binding': claimBinding,
	access,
	host,
	'signing-keys': signingKeys,
	'service-bootstrap': serviceBootstrap,
	spa,
	'service-cli': serviceCli,
	dtos,
};

/** The guide pages for `createApiDocs`, from the catalog and their markdown */
export const guides: readonly ApiGuide[] = GUIDE_CATALOG.map(({ id, title, summary }) => ({
	id,
	title,
	summary,
	page: () => <GuideArticle title={title} summary={summary} source={CONTENT[id]} />,
}));

export { GUIDE_CATALOG, GUIDE_IDS } from './catalog';
